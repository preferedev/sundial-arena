import * as T from 'three'
import { V, Vec } from './geometry'
import { fuse, tick, toss } from './physics'

const ball = new T.SphereGeometry(1, 8, 6)
const casing = new T.CylinderGeometry(0.015, 0.015, 0.067, 8)
const hole = new T.CircleGeometry(0.051, 9)
const black = new T.MeshBasicMaterial({ color: 0x362722 })
const brass = new T.MeshStandardMaterial({ color: 0xffbe48 })
const light = new T.MeshBasicMaterial({ color: 0xffdf72 })
const pathMaterial = new T.LineDashedMaterial({
  color: 0xfff397,
  dashSize: 0.25,
  gapSize: 0.12,
  depthTest: false,
  transparent: true,
  opacity: 0.84,
})
export class Effects {
  debris: { mesh: T.Mesh; v: Vec; life: number; bounce: boolean }[] = []
  holes: T.Mesh[] = []
  path = new T.Line(new T.BufferGeometry(), pathMaterial)
  constructor(public scene: T.Scene) {
    scene.add(this.path)
    this.path.visible = false
    this.path.frustumCulled = false
    this.path.renderOrder = 9
    this.path.geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(new Float32Array((Math.ceil(fuse / tick) + 1) * 3), 3),
    )
  }
  preview(origin: Vec, v: Vec) {
    this.path.visible = true
    const pos = this.path.geometry.attributes.position
    const p = origin.clone()
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, p.x, p.y, p.z)
      if (i + 1 < pos.count) toss(p, v, tick)
    }
    pos.needsUpdate = true
    this.path.computeLineDistances()
  }
  mark(p: Vec, normal: Vec) {
    const dot = this.holes.length < 180 ? new T.Mesh(hole, black) : this.holes.shift()!
    dot.quaternion.setFromUnitVectors(new V(0, 0, 1), normal)
    dot.position.copy(p).addScaledVector(normal, 0.026)
    this.scene.add(dot)
    this.holes.push(dot)
  }
  add(mesh: T.Mesh, p: Vec, v: Vec, life: number, bounce = false) {
    mesh.position.copy(p)
    this.scene.add(mesh)
    this.debris.push({ mesh, v, life, bounce })
  }
  streak(start: Vec, end: Vec) {
    const m = new T.Mesh(ball, light)
    m.scale.set(0.008, 0.008, start.distanceTo(end) / 2)
    m.quaternion.setFromUnitVectors(new V(0, 0, 1), end.clone().sub(start).normalize())
    this.add(m, start.clone().lerp(end, 0.5), new V(), 0.048)
  }
  eject(p: Vec, v: Vec) {
    this.add(new T.Mesh(casing, brass), p, v, 2.6, true)
  }
  spark(p: Vec, n: number, scale = 0.025) {
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(ball, light)
      m.scale.setScalar(scale * (1 + Math.random()))
      this.add(
        m,
        p,
        new V().randomDirection().multiplyScalar(Math.random() * 6),
        0.09 + Math.random() * 0.14,
      )
    }
  }
  update(dt: number) {
    for (const d of this.debris) {
      if (d.bounce) {
        toss(d.mesh.position, d.v, dt)
        d.mesh.rotation.x += dt * d.v.length() * 4
      } else d.mesh.position.addScaledVector(d.v, dt)
      d.life -= dt
      if (d.life <= 0) d.mesh.removeFromParent()
    }
    this.debris = this.debris.filter((d) => d.life > 0)
  }
}
