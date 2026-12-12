import * as T from 'three'
import { solids } from './arena'
import { V, Vec, clamp } from './geometry'

export const tick = 1 / 128
export const fuse = 1.6
export const unit = 40
export function body(p = new V()) {
  return { p, v: new V(), ground: true, duck: 0, hp: 100, armor: 100, blind: 0 }
}
export type Body = ReturnType<typeof body>
export const eye = (a: Body) => a.p.clone().add(new V(0, 1.62 - 0.56 * a.duck, 0))
export function move(
  a: Body,
  wish: Vec,
  speed: number,
  walk = false,
  crouch = false,
  jump = false,
) {
  const { p, v } = a
  a.duck = clamp(a.duck + (crouch ? 1 : -1) * tick * 7, 0, 1)
  const height = 1.8 - 0.56 * a.duck
  const limit = (speed / unit) * (walk ? 0.52 : 1) * (1 - 0.64 * a.duck)
  if (a.ground && jump) {
    v.y = 7.35
    a.ground = false
  }
  if (a.ground) {
    const h = Math.hypot(v.x, v.z)
    const f = Math.max(0, h - Math.max(h, 80 / unit) * 5.2 * tick) / (h || 1)
    v.x *= f
    v.z *= f
  }
  wish.y = 0
  wish.normalize()
  const delta = (a.ground ? limit : Math.min(30 / unit, limit)) - v.dot(wish)
  v.addScaledVector(wish, clamp(delta, 0, (a.ground ? 5.5 : 12) * limit * tick))
  v.y -= 20 * tick
  const r = 0.32
  for (const axis of ['x', 'z'] as const) {
    p[axis] += v[axis] * tick
    for (const { min, max } of solids) {
      if (
        p.y >= max.y - 1e-5 ||
        p.y + height <= min.y ||
        p.x + r <= min.x ||
        p.x - r >= max.x ||
        p.z + r <= min.z ||
        p.z - r >= max.z
      )
        continue
      if (a.ground && max.y - p.y < 0.25) {
        p.y = max.y
        continue
      }
      if (v[axis] !== 0) p[axis] = v[axis] > 0 ? min[axis] - r : max[axis] + r
      v[axis] = 0
    }
  }
  a.ground = false
  const y = p.y
  p.y += v.y * tick
  for (const { min, max } of solids) {
    if (
      p.x + r <= min.x + 1e-6 ||
      p.x - r >= max.x - 1e-6 ||
      p.z + r <= min.z + 1e-6 ||
      p.z - r >= max.z - 1e-6
    )
      continue
    if (y >= max.y - 1e-5 && p.y <= max.y) {
      p.y = max.y
      v.y = 0
      a.ground = true
    } else if (y + height <= min.y && p.y + height >= min.y) {
      p.y = min.y - height
      v.y = 0
    }
  }
}

const tmp = new V()
export function wall(ray: T.Ray, range = 90) {
  let distance = range,
    surface: T.Box3 | undefined
  for (const box of solids)
    if (ray.intersectBox(box, tmp)) {
      const d = tmp.distanceTo(ray.origin)
      if (d < distance) {
        distance = d
        surface = box
      }
    }
  const point = ray.at(distance, new V()),
    normal = new V()
  if (surface)
    for (const axis of ['x', 'y', 'z'] as const) {
      if (Math.abs(point[axis] - surface.min[axis]) < 0.0001) normal[axis] = -1
      if (Math.abs(point[axis] - surface.max[axis]) < 0.0001) normal[axis] = 1
    }
  return { distance, point, normal: normal.normalize(), surface }
}
export function clear(p: Vec, q: Vec) {
  const r = new T.Ray(p, q.clone().sub(p).normalize())
  return !wall(r, p.distanceTo(q) - 0.02).surface
}
const zones = [
  [0, 1.605, 0.402, 0.415, 0.416, 4],
  [0, 1.225, 0.543, 0.35, 0.41, 1],
  [0, 0.89, 0.446, 0.32, 0.354, 1.23],
  [0, 0.37, 0.648, 0.74, 0.32, 0.74],
  [-0.334, 1.17, 0.17, 0.52, 0.4, 0.74],
  [0.334, 1.17, 0.17, 0.52, 0.4, 0.74],
]
export function hit(ray: T.Ray, a: Body, limit: number) {
  let mult = 0
  for (const [x, y, w, h, d, factor] of zones) {
    const center = a.p.clone().add(new V(x, y * (1 - a.duck * 0.34), 0))
    const box = new T.Box3().setFromCenterAndSize(center, new V(w, h * (1 - a.duck * 0.34), d))
    if (ray.intersectBox(box, tmp)) {
      const dist = tmp.distanceTo(ray.origin)
      if (dist < limit) {
        limit = dist
        mult = factor
      }
    }
  }
  return { distance: limit, mult }
}
export function toss(p: Vec, v: Vec, dt: number) {
  v.y -= 12 * dt
  const ray = new T.Ray(p, v.clone().normalize())
  const { surface, point, normal } = wall(ray, v.length() * dt + 0.08)
  if (surface) {
    p.copy(point).addScaledVector(normal, 0.085)
    v.reflect(normal).multiplyScalar(0.57)
    return v.length() > 1
  }
  p.addScaledVector(v, dt)
  return false
}
// Ground-level flow field gives both teams routes back to the relay.
const routes = new Map<number, Vec>()
const key = (x: number, z: number) => x + z * 64
export function navigation() {
  const queue = [new V()]
  routes.set(0, new V())
  for (const p of queue)
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = p.x + dx,
        z = p.z + dz,
        k = key(x, z)
      if (Math.abs(x) > 17 || Math.abs(z) > 18 || routes.has(k) || x >= 13) continue
      if (
        solids.some(
          ({ min, max }) =>
            max.y > 0 &&
            min.y < 1.8 &&
            x > min.x - 0.36 &&
            x < max.x + 0.36 &&
            z > min.z - 0.36 &&
            z < max.z + 0.36,
        )
      )
        continue
      routes.set(k, p)
      queue.push(new V(x, 0, z))
    }
}
export function route(p: Vec) {
  return (routes.get(key(Math.round(p.x), Math.round(p.z))) ?? new V()).clone().sub(p)
}
