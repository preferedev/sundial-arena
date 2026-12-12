import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const V = T.Vector3
export type Vec = T.Vector3
export const pi = Math.PI
export const clamp = T.MathUtils.clamp
export function texture(draw: (c: CanvasRenderingContext2D) => void, size = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d')!)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

// Bake local transforms and tint into a single draw per surface.
export class Batch {
  parts = new Map<T.Material, T.BufferGeometry[]>()
  constructor(public base: T.Material) {}
  shape(g: T.BufferGeometry, color: number, x: number, y: number, z: number, mat = this.base) {
    const geo = g.index ? g.toNonIndexed() : g
    const rgb = new T.Color(color)
    const array = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < array.length; i += 3) rgb.toArray(array, i)
    geo.setAttribute('color', new T.BufferAttribute(array, 3))
    geo.translate(x, y, z)
    if (!this.parts.has(mat)) this.parts.set(mat, [])
    this.parts.get(mat)!.push(geo)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    mat = this.base,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    const g = new T.BoxGeometry(w, h, d)
    if ((mat as T.MeshStandardMaterial).map?.userData.tile) {
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(
          i,
          (uv.getX(i) * (i < 8 ? d : w)) / 3,
          (uv.getY(i) * (i >= 8 && i < 16 ? d : h)) / 3,
        )
      }
    }
    this.shape(g.rotateX(rx).rotateZ(rz).rotateY(ry), col, x, y, z, mat)
  }
  rod(a: Vec, b: Vec, r: number, color: number, top = r, n = 10, mat = this.base) {
    const axis = b.clone().sub(a)
    const g = new T.CylinderGeometry(top, r, axis.length(), n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), axis.normalize()))
    const mid = a.clone().lerp(b, 0.5)
    this.shape(g, color, mid.x, mid.y, mid.z, mat)
  }
  build(parent: T.Object3D, cast = true) {
    const root = new T.Group()
    for (const [mat, parts] of this.parts) {
      const mesh = new T.Mesh(mergeGeometries(parts), mat)
      mesh.castShadow = cast && !mat.transparent
      mesh.receiveShadow = true
      root.add(mesh)
    }
    parent.add(root)
    this.parts.clear()
    return root
  }
}
