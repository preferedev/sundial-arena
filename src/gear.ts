import * as T from 'three'
import { Batch, pi, V } from './geometry'

export const gear = [
  {
    name: 'Helio 30',
    kind: 'Pulse',
    speed: 215,
    mag: 30,
    period: 0.102,
    power: 35,
    kick: 0.012,
    cost: 2400,
  },
  {
    name: 'Veil 20',
    kind: 'Quiet',
    speed: 225,
    mag: 20,
    period: 0.091,
    power: 31,
    kick: 0.008,
    cost: 2150,
  },
  {
    name: 'Orbit X',
    kind: 'Focus',
    speed: 200,
    mag: 5,
    period: 1.34,
    power: 109,
    kick: 0.048,
    cost: 3900,
  },
  {
    name: 'Flint',
    kind: 'Sidearm',
    speed: 230,
    mag: 7,
    period: 0.32,
    power: 56,
    kick: 0.036,
    cost: 500,
  },
  { name: 'Prism', kind: 'Blade', speed: 250, mag: 0, period: 0.43, power: 62, kick: 0, cost: 0 },
  { name: 'Mist', kind: 'Smoke', speed: 245, mag: 1, period: 0.6, power: 0, kick: 0, cost: 250 },
  { name: 'Nova', kind: 'Burst', speed: 245, mag: 1, period: 0.6, power: 0, kick: 0, cost: 300 },
  { name: 'Glint', kind: 'Flash', speed: 245, mag: 1, period: 0.6, power: 0, kick: 0, cost: 150 },
]
export function drift(id: number, n: number) {
  if (id > 1) return [0, 0]
  const lift = Math.min(n, 9) * 0.005 + Math.sin(n * 0.82) * 0.002
  const sway = n < 6 ? Math.sin(n) * 0.0013 : Math.sin((n - 6) * 0.46) * 0.027
  const scale = id === 1 ? 0.56 : 1
  return [sway * scale, lift * scale]
}
const ink = 0x142230,
  rubber = 0x20212a,
  steel = 0x516274,
  ivory = 0xfff4da,
  amber = 0xff9518,
  aqua = 0x15eace
const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.27, roughness: 0.49 })
const glow = new T.MeshBasicMaterial({ vertexColors: true })
export function equipment(parent: T.Scene, id: number) {
  const batch = new Batch(metal),
    box = batch.box.bind(batch),
    rod = batch.rod.bind(batch)
  const color = [ivory, 0x11a69c, 0xed6335, 0xfabb34, aqua, 0x70bbab, 0xfc5a38, ivory][id]
  function tube(z: number, end: number, y: number, r: number, col: number, r2 = r) {
    rod(new V(0, y, z), new V(0, y, end), r, col, r2, 16)
  }
  function hand(x: number, y: number, z: number, side: number) {
    const wrist = new V(x + 0.06 * side, y - 0.057, z + 0.046)
    const cuff = new V(x + 0.12 * side, y - 0.127, z + 0.14)
    rod(cuff, new V(x + 0.38 * side, y - 0.34, z + 0.46), 0.086, ink, 0.115)
    rod(cuff, wrist, 0.087, steel, 0.066)
    rod(cuff.clone().lerp(wrist, 0.36), wrist, 0.08, rubber, 0.067)
    rod(cuff.clone().lerp(wrist, 0.14), cuff.clone().lerp(wrist, 0.25), 0.089, amber, 0.088)
    rod(wrist, new V(x, y, z), 0.063, rubber, 0.062)
    box(x, y, z, 0.112, 0.115, 0.124, ink, metal, side * 0.34)
    for (let i = 0; i < 4; i++) {
      const f = z - 0.057 + i * 0.031
      box(x - 0.033 * side, y + 0.039, f, 0.09, 0.052, 0.03, rubber, metal, 0.46 * side)
      box(x + 0.035 * side, y + 0.042, f, 0.041, 0.031, 0.026, steel, metal, 0.4 * side)
    }
    box(x + 0.054 * side, y + 0.058, z + 0.031, 0.04, 0.08, 0.085, rubber, metal, 0.25 * side)
  }
  hand(0.027, -0.139, 0.045, 1)
  if (id < 4) {
    const short = id === 3
    const length = short ? 0.194 : id === 2 ? 0.72 : 0.53
    if (!short) {
      hand(-0.043, -0.089, -0.298, -1)
      tube(-0.31, -length - 0.13, 0, 0.04, ink)
      tube(-length, -length - 0.152, 0.005, id === 1 ? 0.055 : 0.038, steel)
      for (let i = 0; i < 5; i++)
        tube(
          -length - 0.035 * i,
          -length - 0.035 * i - 0.017,
          0.005,
          id === 1 ? 0.058 : 0.042,
          rubber,
        )
      box(0, -0.013, -0.29, 0.098, 0.117, 0.27, ink)
      box(0, 0.02, -0.32, 0.107, 0.077, 0.29, color)
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++)
          box(s * 0.054, 0.029, -0.43 + i * 0.031, 0.005, 0.029, 0.017, ink, metal, 0, 0, 0.32)
        box(s * 0.056, -0.009, -0.306, 0.004, 0.009, 0.25, amber)
      }
      box(0, -0.157, -0.127, 0.074, 0.23, 0.108, ink, metal, 0, 0, 0.23)
      box(0, -0.262, -0.155, 0.083, 0.047, 0.118, color, metal, 0, 0, 0.23)
      box(0, -0.035, 0.174, 0.1, 0.123, 0.21, ink)
      box(0, 0.006, 0.185, 0.11, 0.059, 0.18, color)
    }
    box(0, -0.134, 0.047, 0.078, 0.198, 0.094, rubber, metal, 0, 0, -0.19)
    box(0, -0.02, -0.044, 0.12, 0.135, 0.301, ink)
    box(0, 0.019, -0.047, 0.126, 0.084, 0.29, color)
    box(0, 0.057, -0.043, 0.096, 0.027, 0.276, steel)
    for (let i = 0; i < 13; i++) box(0, 0.075, 0.078 - 0.021 * i, 0.099, 0.016, 0.014, ink)
    for (const s of [-1, 1]) {
      box(0.062 * s, -0.016, -0.068, 0.009, 0.057, 0.215, steel)
      box(0.068 * s, -0.016, -0.068, 0.004, 0.039, 0.19, ink)
      box(0.071 * s, -0.01, -0.072, 0.005, 0.007, 0.124, aqua, glow)
      for (let i = 0; i < 3; i++)
        box(0.065 * s, 0.026, 0.072 - 0.022 * i, 0.005, 0.049, 0.013, ink, metal, 0, 0, -0.41)
      for (const z of [-0.157, 0.026, 0.081])
        rod(new V(0.06 * s, -0.029, z), new V(0.074 * s, -0.029, z), 0.009, amber, 0.009, 6)
    }
    if (id === 2) {
      for (const z of [-0.21, 0.025]) box(0, 0.104, z, 0.067, 0.09, 0.05, ink)
      tube(-0.42, 0.113, 0.159, 0.054, rubber)
      tube(-0.4, -0.29, 0.159, 0.097, steel, 0.054)
      tube(-0.39, -0.36, 0.159, 0.094, amber)
      tube(0.006, 0.144, 0.159, 0.066, ink, 0.082)
      tube(0.14, 0.153, 0.159, 0.084, amber)
      tube(0.153, 0.161, 0.159, 0.077, rubber)
      tube(0.161, 0.163, 0.159, 0.061, 0x21699e)
      tube(0.163, 0.164, 0.159, 0.049, 0x123452)
      rod(new V(0, 0.201, -0.09), new V(0, 0.253, -0.09), 0.044, ink)
      rod(new V(-0.101, 0.159, -0.09), new V(0, 0.159, -0.09), 0.042, ink)
      rod(new V(-0.105, 0.159, -0.09), new V(-0.09, 0.159, -0.09), 0.039, color)
    } else {
      box(0, 0.092, 0.043, 0.1, 0.026, 0.05, ink)
      for (const s of [-1, 1]) box(0.04 * s, 0.11, 0.041, 0.019, 0.035, 0.049, ink)
      box(0, 0.097, -length + 0.047, 0.017, 0.061, 0.027, ink)
      box(0, 0.122, -length + 0.047, 0.018, 0.014, 0.028, aqua, glow)
    }
  } else if (id === 4) {
    box(0, -0.068, 0, 0.065, 0.22, 0.058, ink)
    box(0, 0.016, 0, 0.052, 0.049, 0.19, amber)
    const blade = new T.Shape()
    blade.moveTo(-0.056, 0)
    blade.lineTo(0.05, 0.38)
    blade.lineTo(0.073, 0.1)
    blade.lineTo(0.049, 0)
    batch.shape(
      new T.ExtrudeGeometry(blade, {
        depth: 0.013,
        bevelThickness: 0.005,
        bevelSize: 0.004,
      }).rotateY(pi / 2),
      color,
      0,
      0.041,
      0,
    )
    box(-0.007, 0.174, 0.021, 0.01, 0.26, 0.031, steel, metal, 0, 0, -0.13)
  } else {
    rod(new V(0, -0.12, 0), new V(0, 0.073, 0), 0.086, color, 0.086, 12)
    for (const y of [-0.098, 0.017, 0.063]) rod(new V(0, y, 0), new V(0, y + 0.024, 0), 0.09, ink)
    box(0, 0.099, 0, 0.078, 0.058, 0.085, steel)
    batch.shape(new T.TorusGeometry(0.043, 0.007, 8, 24).rotateY(0.4), amber, -0.04, 0.116, 0.05)
  }
  return batch.build(parent, false)
}

export function drone(scene: T.Scene, team: number) {
  const b = new Batch(metal),
    box = b.box.bind(b)
  const col = team ? 0xf25424 : 0x1ba8b5
  box(0, 1.08, 0, 0.49, 0.61, 0.32, ink)
  box(0, 1.21, 0, 0.54, 0.36, 0.36, col)
  box(0, 1.23, 0.187, 0.26, 0.2, 0.05, steel)
  box(0, 1.23, 0.22, 0.12, 0.036, 0.02, ivory, glow)
  for (let i = 0; i < 3; i++) box(0, 1.05 - 0.082 * i, 0.15, 0.42, 0.059, 0.1, rubber)
  b.shape(new T.SphereGeometry(0.21, 12, 10).scale(0.91, 1.11, 1), col, 0, 1.61, 0)
  box(0, 1.62, 0.12, 0.36, 0.158, 0.15, ink)
  box(0, 1.635, 0.204, 0.255, 0.043, 0.014, team ? 0xffc52f : aqua, glow)
  for (const s of [-1, 1]) {
    box(0.303 * s, 1.276, 0, 0.16, 0.21, 0.32, col)
    b.rod(new V(0.305 * s, 1.23, 0), new V(0.318 * s, 0.98, 0.14), 0.102, rubber)
    b.rod(new V(0.318 * s, 0.98, 0.14), new V(0.101 * s, 1.19, 0.41), 0.091, steel)
    box(0.18 * s, 0.59, 0, 0.199, 0.455, 0.225, steel, metal, s * 0.16)
    box(0.217 * s, 0.391, 0.06, 0.175, 0.18, 0.18, col)
    box(0.24 * s, 0.22, 0, 0.18, 0.31, 0.21, ink)
    box(0.24 * s, 0.086, 0.025, 0.205, 0.166, 0.32, rubber)
  }
  box(0.072, 1.21, 0.46, 0.129, 0.155, 0.53, ink)
  box(0.072, 1.237, 0.7, 0.113, 0.105, 0.13, col)
  return b.build(scene, false)
}
