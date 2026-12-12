import * as T from 'three'
import { Batch, pi, texture, V } from './geometry'

export const solids: T.Box3[] = []
export const site = new V(0, 0, 0)
export const inSite = (p: T.Vector3) => Math.hypot(p.x, p.z) < 3.35 && p.y < 0.4
export const area = (p: T.Vector3) =>
  inSite(p)
    ? 'Relay A'
    : p.x > 13
      ? 'Sunken lane'
      : p.x < -10
        ? 'West walk'
        : p.z < -8
          ? 'Old quarter'
          : p.z > 7
            ? 'South terrace'
            : 'Sun court'
let seed = 147
function rand() {
  seed = (1664525 * seed + 1013904223) >>> 0
  return seed / 4294967296
}

function finish(tile: 'stone' | 'plaster' | 'boards') {
  const map = texture((c) => {
    c.fillStyle = '#f5f0e7'
    c.fillRect(0, 0, 512, 512)
    const step = tile === 'stone' ? 64 : 42.67
    if (tile !== 'plaster')
      for (let y = 0; y < 512; y += step) {
        const width = tile === 'stone' ? 128 : 540
        for (let x = (y / step) % 2 ? -width / 2 : 0; x < 512; x += width) {
          c.fillStyle = 'rgba(90,52,32,' + rand() * 0.105 + ')'
          c.fillRect(x, y, width, step)
          c.strokeStyle = '#653b233f'
          c.lineWidth = 2
          c.strokeRect(x, y, width, step)
          c.strokeStyle = '#fff9'
          c.strokeRect(x + 2, y + 2, width - 4, step - 4)
        }
      }
    for (let i = 0; i < 20000; i++) {
      c.fillStyle = i % 3 ? 'rgba(96,54,30,.045)' : 'rgba(255,255,255,.15)'
      const s = rand() ** 5 * 9 + 1
      c.fillRect(
        rand() * 512,
        rand() * 512,
        tile === 'boards' ? s * 7 : s,
        tile === 'boards' ? 1 : s,
      )
    }
    const pix = c.getImageData(0, 0, 512, 512)
    for (let i = 0; i < pix.data.length; i += 4) {
      const v = 22 * (rand() - 0.5)
      for (let k = 0; k < 3; k++) pix.data[i + k] += v
    }
    c.putImageData(pix, 0, 0)
  })
  map.userData.tile = true
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    roughness: 0.94,
    bumpMap: map,
    bumpScale: 0.018,
  })
}

export function arena(scene: T.Scene) {
  const stone = finish('stone'),
    plaster = finish('plaster'),
    wood = finish('boards')
  const plain = new T.MeshStandardMaterial({ vertexColors: true })
  const b = new Batch(plain),
    box = b.box.bind(b)
  const sand = 0xe4bb8e,
    cream = 0xffe3b9,
    terra = 0xc67b54,
    teal = 0x147c80,
    dark = 0x233846,
    gold = 0xffb543
  const shade = new T.MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    map: texture((c) => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
      g.addColorStop(0, '#351c18a6')
      g.addColorStop(1, '#351c1800')
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)
    }, 256),
  })
  function shadow(x: number, y: number, z: number, w: number, d: number) {
    b.shape(new T.PlaneGeometry(w, d).rotateX(-pi / 2), 0xffffff, x, y + 0.009, z, shade)
  }
  function solid(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col = sand,
    mat: T.Material = stone,
  ) {
    solids.push(new T.Box3(new V(x - w / 2, y, z - d / 2), new V(x + w / 2, y + h, z + d / 2)))
    box(x, y + h / 2, z, w, h, d, col, mat)
    if (y === 0) shadow(x, 0, z, w * 1.6 + 1, d * 1.6 + 1)
  }
  solid(-3, -2, -1.5, 32, 2, 39, 0xf8dbb5)
  solid(16, -2, -1.5, 6, 0.8, 39, 0xd7b791)
  for (const z of [-11, 10])
    for (let i = 0; i < 6; i++) solid(13.25 + i * 0.5, -1.2, z, 0.5, 1.2 - i * 0.2, 4)
  solid(-14, 0, -1, 5, 1.4, 20)
  for (let i = 0; i < 8; i++)
    for (const dir of [-1, 1]) solid(-14, 0, -1 + dir * (10.2 + i * 0.4), 5, 1.4 - i * 0.175, 0.4)
  for (const z of [-8, 5]) solid(-11.65, 1.4, z, 0.4, 0.82, 5, cream)
  // Layered skyline beyond the perimeter.
  const sky = new T.Mesh(
    new T.SphereGeometry(117, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 v; void main(){
      vec3 d=normalize(v);float h=pow(max(0.,d.y),.48);
      vec3 c=mix(vec3(1.,.87,.67),vec3(.028,.34,.81),min(h*1.43,1.));
      float s=max(dot(d,normalize(vec3(-.64,.72,-.33))),0.);
      gl_FragColor=vec4(c+vec3(1.,.8,.48)*(pow(s,25.)*.42+pow(s,1800.)),1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  scene.add(sky)
  scene.fog = new T.FogExp2(0xffe6c8, 0.017)
  scene.add(new T.HemisphereLight(0xfffaff, 0xffc3a1, 1.72))
  const sun = new T.DirectionalLight(0xffefd6, 2.32)
  sun.position.set(-22, 31, 14)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -29, right: 29, top: 29, bottom: -29, far: 85 })
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.00023
  scene.add(sun)
  for (let i = 0; i < 55; i++) {
    const a = i * 2.4
    b.shape(
      new T.ConeGeometry(11 + rand() * 12, 17 + rand() * 31, 7),
      0x96786c,
      Math.cos(a) * 66,
      0,
      Math.sin(a) * 66,
    )
    const x = Math.cos(a) * 35,
      z = Math.sin(a) * 35,
      h = 4 + rand() * 8
    box(x, h / 2, z, 6, h, 6, i % 3 ? cream : sand, plaster)
    box(x, h, z, 6.4, 0.28, 6.4, terra)
    for (let j = -1; j <= 1; j++)
      box(x + j * 1.5, h - 1.3, z + Math.sign(-z) * 3.01, 0.65, 1.35, 0.04, dark)
  }
  function facade(x: number, z: number, w: number, h: number, d: number, color: number, front = 1) {
    solid(x, -1.2, z, w, h + 1.2, d, color, plaster)
    box(x, h, z, w + 0.35, 0.28, d + 0.35, cream, stone)
    box(x, h - 0.42, z, w + 0.15, 0.14, d + 0.15, terra)
    box(x, 0.5, z, w + 0.09, 1, d + 0.09, sand, stone)
    const face = z + (front * d) / 2
    for (let i = x - w / 2 + 0.95; i < x + w / 2 - 0.55; i += 1.95) {
      const y = h - 2.1
      box(i, y, face, 0.94, 1.85, 0.18, cream)
      box(i, y, face + front * 0.11, 0.77, 1.65, 0.1, dark)
      for (let j = -1; j <= 1; j += 2)
        box(i + j * 0.3, y, face + front * 0.19, 0.28, 1.61, 0.11, teal, wood)
      box(i, y - 0.9, face, 1.24, 0.14, 0.64, cream)
      box(i, h + 0.33, z + front * (d / 2 - 0.2), 0.83, 0.6, 0.45, color, stone)
    }
  }
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      facade(-15 + j * 10, dir * 20.5 - 1.5, 10, 5 + rand() * 5, 4, j % 2 ? cream : terra, -dir)
      const z = -16.5 + j * 10,
        x = dir * 20
      facade(x, z, 3, 6 + rand() * 4, 10, j % 2 ? sand : cream)
      for (let k = -3; k <= 3; k += 2) {
        box(dir * 18.45, 4.7, z + k, 0.18, 2, 1.15, dark)
        box(dir * 18.33, 4.7, z + k, 0.16, 1.92, 1, teal, wood)
        box(dir * 18.3, 3.65, z + k, 0.55, 0.18, 1.45, cream)
      }
    }
  }
  facade(-8, -8.2, 7, 6.6, 3, terra)
  facade(7, -8.2, 7, 8.45, 3, cream)
  facade(-9.5, 4.5, 4, 5.6, 6, cream)
  facade(10, 5.75, 6, 6.25, 5, sand)
  facade(-8, 14, 7, 5, 3, sand, -1)
  facade(6, 15, 5, 5, 2, terra, -1)
  solid(11.75, 0, -5, 2.5, 2.75, 8)
  solid(-10.35, 0, -2.6, 2.3, 2.15, 7, terra, plaster)
  function arch(cx: number, z: number, r: number, y: number) {
    solid(cx, y + r, z, 2 * r + 0.9, 0.84, 1.22, cream, plaster)
    for (const side of [-1, 1]) {
      solid(cx + side * (r + 0.27), 0, z, 0.54, y + r, 1.25, cream)
      box(cx + side * (r + 0.27), y, z, 0.74, 0.24, 1.46, terra)
    }
    for (let i = 0; i < 23; i++) {
      const a = (pi * (i + 0.5)) / 23
      const x = cx + (r + 0.25) * Math.cos(a)
      const rise = (r + 0.25) * Math.sin(a)
      box(x, y + rise, z, 0.58, ((r + 0.6) * pi) / 23, 1.42, i % 2 ? cream : 0xc48555, stone, a)
      const height = Math.max(0.01, r - rise)
      box(x, y + r - height / 2, z, 0.56, height, 1.18, sand, plaster)
      box(
        cx + (r + 0.62) * Math.cos(a),
        y + (r + 0.62) * Math.sin(a),
        z,
        0.15,
        ((r + 0.71) * pi) / 23,
        1.49,
        teal,
        plain,
        a,
      )
    }
    box(cx, y + r + 0.85, z, 2 * r + 1.3, 0.22, 1.6, terra)
  }
  arch(-0.5, -7.2, 3.5, 2.2)
  // Observatory with fluted dome and brass finial.
  function dome(x: number, y: number, z: number, r: number) {
    b.rod(new V(x, y, z), new V(x, y + 0.8, z), r, cream, r, 32)
    b.shape(
      new T.SphereGeometry(r, 36, 18, 0, 2 * pi, 0, pi / 2).scale(1, 1.17, 1),
      teal,
      x,
      y + 0.8,
      z,
    )
    for (let i = 0; i < 24; i++) {
      const a = (i * pi) / 12
      const pts = []
      for (let j = 0; j <= 10; j++) {
        const t = (j * pi) / 20
        pts.push(
          new V(
            Math.cos(a) * Math.sin(t) * r,
            Math.cos(t) * r * 1.17,
            Math.sin(a) * Math.sin(t) * r,
          ),
        )
      }
      b.shape(
        new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 0.036, 5, false),
        0x55c4ba,
        x,
        y + 0.8,
        z,
      )
    }
    b.rod(new V(x, y, z), new V(x, y + 2 + r * 1.17, z), 0.14, gold, 0.03)
    b.shape(new T.SphereGeometry(0.19), gold, x, y + 1.34 + r * 1.17, z)
  }
  dome(7, 8.56, -8.2, 2.36)
  facade(-5.3, -15.7, 3.25, 12.8, 3.25, sand)
  for (const h of [9, 9.32, 12.5]) box(-5.3, h, -15.7, 3.55, 0.17, 3.55, teal)
  dome(-5.3, 12.9, -15.7, 1.48)
  // Timber gate at the far end of the courtyard.
  for (const z of [-19.45, 16.45])
    for (const s of [-1, 1]) {
      box(1.24 * s, 2, z, 2.44, 4, 0.25, 0x905033, wood)
      for (const y of [0.5, 2.1, 3.6]) {
        box(1.24 * s, y, z, 2.46, 0.14, 0.31, 0x473431)
        for (let q = 1; q < 6; q++) box(q * 0.41 * s, y, z, 0.056, 0.063, 0.35, gold)
      }
      b.shape(
        new T.TorusGeometry(0.18, 0.031, 8, 16),
        gold,
        0.42 * s,
        1.67,
        z - Math.sign(z) * 0.22,
      )
    }
  function label(x: number, y: number, z: number, size: number, turn: number, ground = false) {
    const map = texture((c) => {
      c.strokeStyle = c.fillStyle = '#e74921'
      c.lineWidth = 20
      c.beginPath()
      c.arc(256, 256, 224, 0.1, pi * 1.92)
      c.stroke()
      c.font = '1000 358px Arial'
      c.textAlign = 'center'
      c.fillText('A', 256, 373)
      c.globalCompositeOperation = 'destination-out'
      for (let j = 0; j < 4500; j++) c.fillRect(rand() * 512, rand() * 512, rand() * 4, rand() * 4)
    })
    const tag = new T.Mesh(
      new T.PlaneGeometry(size, size),
      new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.92, depthWrite: false }),
    )
    tag.position.set(x, y, z)
    tag.rotation.set(ground ? -pi / 2 : 0, turn, ground ? 0.19 : -0.09)
    tag.receiveShadow = true
    scene.add(tag)
  }
  label(0, 0.023, 0, 7.25, 0, true)
  label(5.24, 2.62, -6.64, 3.05, 0)
  label(-7.42, 2.6, 4.4, 2.95, pi / 2)
  for (const s of [-1, 1]) {
    const x = s < 0 ? -9.4 : 10,
      z = s < 0 ? 7.5 : 8.25
    for (let i = -4; i <= 4; i++) {
      box(
        x + i * 0.54,
        3.68,
        z + 0.63,
        0.55,
        0.09,
        1.62,
        i % 2 ? cream : 0xdf5134,
        plain,
        0,
        0,
        0.24,
      )
      box(x + i * 0.54, 3.34, z + 1.4, 0.55, 0.36, 0.09, i % 2 ? cream : 0xdf5134)
    }
    box(x, 1.46, z, 3.6, 2.9, 0.12, teal, wood)
  }
  function crate(x: number, z: number, y = 0, s = 1.55) {
    solid(x, y, z, s, s, s, 0xc28b55, wood)
    for (const dir of [-1, 1]) {
      for (const k of [-1, 1]) {
        box(x + s * 0.439 * k, y + s / 2, z + dir * s * 0.5, 0.16, s, 0.085, 0x86502e)
        box(x, y + s * (0.5 + k * 0.435), z + dir * s * 0.5, s, 0.14, 0.08, 0x885431)
        box(x + dir * s * 0.5, y + s * (0.5 + k * 0.437), z, 0.08, 0.16, s, 0x865637)
      }
      box(x, y + s * 0.5, z + dir * s * 0.51, s * 1.21, 0.14, 0.085, 0xf0bf7b, wood, (dir * pi) / 4)
      box(
        x + dir * s * 0.51,
        y + s * 0.5,
        z,
        0.075,
        0.14,
        s * 1.23,
        0xeeb57a,
        wood,
        0,
        0,
        (dir * pi) / 4,
      )
      box(x, y + s * 0.81, z + dir * s * 0.54, 0.49, 0.16, 0.03, 0x293e48)
    }
  }
  for (const [x, z] of [
    [-4.4, 1.8],
    [-4.4, 0.2],
    [4, -3.8],
    [4.7, 4.3],
    [-6, 8.9],
    [-2, 14],
    [8, -12.4],
    [-7, -4.8],
    [10, 11],
    [1, -15],
  ])
    crate(x, z)
  crate(-4.4, 0.2, 1.55)
  crate(4.7, 4.3, 1.55)
  crate(-14, 1, 1.4)
  crate(16, -3, -1.2)
  for (const [x, z] of [
    [-3, 2],
    [-5, 7.8],
    [6, 4],
    [6.4, 3.1],
    [-8, -4],
    [2, -14],
    [10, -0.1],
  ]) {
    solids.push(new T.Box3(new V(x - 0.39, 0, z - 0.39), new V(x + 0.39, 1.14, z + 0.39)))
    shadow(x, 0, z, 2, 2)
    b.rod(new V(x, 0, z), new V(x, 1.14, z), 0.42, teal, 0.42, 20)
    for (const h of [0.02, 0.36, 0.8, 1.1])
      b.rod(new V(x, h, z), new V(x, h + 0.055, z), 0.441, dark, 0.441, 20)
    b.rod(new V(x, 0.46, z), new V(x, 0.66, z), 0.43, cream, 0.43, 20)
  }
  function palm(x: number, z: number, h: number) {
    const top = new V(x + 0.57, h, z)
    b.rod(new V(x, -1.2, z), top, 0.29, 0x855334, 0.16, 10, wood)
    for (let j = 0; j < 16; j++) {
      const a = j * 2.4,
        dir = new V(Math.cos(a), 0, Math.sin(a))
      const perp = new V(-dir.z, 0, dir.x)
      const k = rand()
      const point = (t: number) =>
        top
          .clone()
          .addScaledVector(dir, t * (2.3 + k * 1.65))
          .add(new V(0, t * (5 - 2 * k) - t * t * 5, 0))
      const color = [0x356035, 0x709337, 0x508548, 0x97ab40][j % 4]
      for (let i = 0; i < 13; i++) {
        const t = i / 13,
          p = point(t),
          q = point(t + 0.08)
        b.rod(p, q, 0.047, color, 0.04, 4)
        for (const side of [-1, 1]) {
          const end = p
            .clone()
            .addScaledVector(perp, side * (0.18 + 0.44 * Math.sin(t * pi)))
            .addScaledVector(dir, 0.46)
          end.y -= 0.3
          const g = new T.BufferGeometry().setFromPoints([p, q, end, p, end, q])
          g.computeVertexNormals()
          g.setAttribute('uv', new T.Float32BufferAttribute(new Array(12).fill(0), 2))
          b.shape(g, color, 0, 0, 0)
        }
      }
    }
    solids.push(new T.Box3(new V(x - 0.18, -1.2, z - 0.24), new V(x + 0.45, h, z + 0.24)))
  }
  palm(-7, -4.4, 8.1)
  palm(9, -3.5, 6.5)
  palm(14, 8, 9)
  palm(-11, 12, 8)
  palm(4, -17, 9)
  for (const z of [-4, 7, 13]) {
    const pts = []
    for (let i = 0; i <= 32; i++) {
      const t = i / 32
      const p = new V(-11 + t * 22, 7.7 - 2.55 * Math.sin(pi * t) + t, z + t * 2)
      pts.push(p)
      if (i % 2 === 1)
        b.shape(
          new T.ConeGeometry(0.37, 0.88, 3).rotateX(pi),
          [teal, terra, gold, cream][(i >> 1) % 4],
          p.x,
          p.y - 0.43,
          p.z,
        )
    }
    b.shape(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 32, 0.026, 5, false), dark, 0, 0, 0)
  }
  b.build(scene)
}
