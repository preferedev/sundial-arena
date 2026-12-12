import * as T from 'three'
import { solids } from './arena'
import { V, Vec } from './geometry'

// Flood a local voxel grid from the canister. Distance through open cells
// controls the time of arrival around solid corners and through doorways.
function volume(center: Vec) {
  const n = 40,
    data = new Uint8Array(n ** 3),
    queue: number[] = []
  const p = new V()
  const bounds = new T.Box3().setFromCenterAndSize(center, new V(8, 8, 8))
  const nearby = solids.filter((box) => bounds.intersectsBox(box))
  let nearest = Infinity,
    start = 0
  for (let i = 0; i < data.length; i++) {
    p.set((i % n) + 0.5, (Math.floor(i / n) % n) + 0.5, Math.floor(i / n / n) + 0.5)
      .multiplyScalar(8 / n)
      .subScalar(4)
      .add(center)
    if (nearby.some((box) => box.containsPoint(p))) data[i] = 255
    else {
      const d = p.distanceToSquared(center)
      if (d < nearest) {
        nearest = d
        start = i
      }
    }
  }
  data[start] = 1
  queue.push(start)
  for (const i of queue) {
    const x = i % n,
      y = Math.floor(i / n) % n,
      z = Math.floor(i / n / n)
    if (x === 0 || x === n - 1 || y === 0 || y === n - 1 || z === 0 || z === n - 1) continue
    for (const k of [i - 1, i + 1, i - n, i + n, i - n * n, i + n * n])
      if (!data[k]) {
        data[k] = data[i] + 1
        queue.push(k)
      }
  }
  for (let i = 0; i < data.length; i++) if (!data[i]) data[i] = 255
  const tex = new T.Data3DTexture(data, n, n, n)
  tex.format = T.RedFormat
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
const fragmentShader = `
precision highp sampler3D;
uniform sampler3D cells;
uniform sampler2D depthMap;
uniform mat4 inverseProjection;
uniform vec2 resolution;
uniform vec3 center,starts[6],dirs[6];
uniform float age,blast,radii[6];
varying vec3 exitPoint;
float hash(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float noise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec2 e=vec2(1.,0.);
  return mix(mix(mix(hash(i),hash(i+e.xyy),f.x),mix(hash(i+e.yxy),hash(i+e.xxy),f.x),f.y),
  mix(mix(hash(i+e.yyx),hash(i+e.xyx),f.x),mix(hash(i+e.yxx),hash(i+e.xxx),f.x),f.y),f.z);
}
void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec4 scenePos=inverseProjection*vec4(uv*2.-1.,texture2D(depthMap,uv).x*2.-1.,1.);
  float endT=min(length(scenePos.xyz/scenePos.w),distance(exitPoint,cameraPosition));
  vec3 eye=cameraPosition-center, dir=normalize(exitPoint-cameraPosition);
  float b=dot(eye,dir), disc=b*b-dot(eye,eye)+15.9;
  if(disc<=0.) discard;
  float t=max(0.,-b-sqrt(disc));
  endT=min(endT,-b+sqrt(disc));
  if(t>=endT)discard;
  float stepSize=max(.085,(endT-t)/44.);
  t+=stepSize*hash(vec3(gl_FragCoord.xy,1.));
  float expand=smoothstep(0.,1.25,age)*(1.-smoothstep(14.,17.,age));
  vec4 col=vec4(0.);
  for(int i=0;i<45;i++){
    if(t>endT||col.a>.985)break;
    vec3 p=eye+t*dir;
    t+=stepSize;
    float route=texture(cells,p*.125+.5).r*255.;
    if(route>30.*expand)continue;
    vec3 q=p-vec3(.08,.18,0.)*age;
    float n=noise(q*1.04)+.5*noise(q*2.84)+.21*noise(q*7.);
    float density=3.06*expand-length(p*vec3(1.,1.24,1.))+(n-.83)*1.4;
    if(density<=0.)continue;
    float hole=1.;
    for(int j=0;j<6;j++){
      if(radii[j]>.001){
        vec3 delta=p+center-starts[j];
        float d=length(delta-dirs[j]*max(0.,dot(delta,dirs[j])));
        hole=min(hole,smoothstep(radii[j]*.7,radii[j],d));
      }
    }
    float light=clamp(.48+p.y*.125-p.x*.076+p.z*.045+(n-.85)*.41,0.,1.);
    vec3 tint=mix(vec3(.12,.16,.21),vec3(.94,.86,.73),light);
    float a=1.-exp(-min(1.,density)*stepSize*hole*2.4*blast);
    col+=vec4(tint,1.)*a*(1.-col.a);
  }
  gl_FragColor=vec4(col.rgb/max(col.a,.001),col.a);
  #include <colorspace_fragment>
}`
const cube = new T.BoxGeometry(8, 8, 8)
class Cloud {
  age = 0
  blast = 0
  next = 0
  cells: T.Data3DTexture
  material: T.ShaderMaterial
  mesh: T.Mesh
  starts = Array.from({ length: 6 }, () => new V())
  dirs = Array.from({ length: 6 }, () => new V())
  radii = new Float32Array(6)
  constructor(
    public center: Vec,
    scene: T.Scene,
    target: T.WebGLRenderTarget,
    camera: T.Camera,
  ) {
    this.cells = volume(center)
    this.material = new T.ShaderMaterial({
      transparent: true,
      side: T.BackSide,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        cells: { value: this.cells },
        center: { value: center },
        age: { value: 0 },
        blast: { value: 1 },
        starts: { value: this.starts },
        dirs: { value: this.dirs },
        radii: { value: this.radii },
        depthMap: { value: target.depthTexture },
        resolution: { value: new T.Vector2(target.width, target.height) },
        inverseProjection: { value: camera.projectionMatrixInverse },
      },
      vertexShader: `varying vec3 exitPoint; void main(){
        exitPoint=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(exitPoint,1.);
      }`,
      fragmentShader,
    })
    this.mesh = new T.Mesh(cube, this.material)
    this.mesh.position.copy(center)
    scene.add(this.mesh)
  }
  reset(p: Vec) {
    this.center.copy(p)
    this.mesh.position.copy(p)
    this.radii.fill(0)
    this.age = this.blast = this.next = 0
    this.material.uniforms.age.value = 0
    this.material.uniforms.blast.value = 1
    this.cells.dispose()
    this.cells = volume(p)
    this.material.uniforms.cells.value = this.cells
  }
  dispose() {
    this.mesh.removeFromParent()
    this.material.dispose()
    this.cells.dispose()
  }
}
export class Mist {
  clouds: Cloud[] = []
  // Retain one compiled material across effects to avoid shader stalls mid-round.
  private idle?: Cloud
  scene = new T.Scene()
  target = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1) })
  plane = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.MeshBasicMaterial({ map: this.target.texture, depthTest: false }),
  )
  ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  add(p: Vec, camera: T.Camera) {
    if (this.clouds.length === 4) this.clouds.shift()!.dispose()
    const center = p.clone().add(new V(0, 1.23, 0))
    if (this.idle) {
      this.idle.reset(center)
      this.scene.add(this.idle.mesh)
      this.clouds.push(this.idle)
      this.idle = undefined
    } else {
      this.clouds.push(new Cloud(center, this.scene, this.target, camera))
    }
  }
  carve(ray: T.Ray, distance: number) {
    for (const c of this.clouds) {
      if (ray.distanceToPoint(c.center) > 3.9 || ray.origin.distanceTo(c.center) > distance + 3.9)
        continue
      const i = c.next++ % 6
      c.starts[i].copy(ray.origin)
      c.dirs[i].copy(ray.direction)
      c.radii[i] = 0.57
    }
  }
  obscures(p: Vec, q: Vec) {
    const sight = new T.Ray(p, q.clone().sub(p).normalize())
    const length = p.distanceTo(q)
    return this.clouds.some((c) => {
      if (c.blast > 0.18 || c.age < 0.6 || c.age > 16) return false
      const offset = c.center.clone().sub(p)
      const along = offset.dot(sight.direction)
      const chordSq = 2.56 ** 2 - offset.lengthSq() + along * along
      if (chordSq <= 0) return false
      const halfChord = Math.sqrt(chordSq)
      const enter = Math.max(0, along - halfChord)
      const leave = Math.min(length, along + halfChord)
      if (enter >= leave) return false
      // A straight passage must cover both ends of the visible chord.
      const start = sight.at(enter, new V())
      const end = sight.at(leave, new V())
      return !c.radii.some((r, i) => {
        if (r <= 0.12) return false
        const hole = new T.Ray(c.starts[i], c.dirs[i])
        return hole.distanceToPoint(start) < r * 0.6 && hole.distanceToPoint(end) < r * 0.6
      })
    })
  }
  update(dt: number) {
    for (const c of this.clouds) {
      c.age += dt
      c.blast = Math.max(0, c.blast - dt)
      c.material.uniforms.age.value = c.age
      c.material.uniforms.blast.value = 1 - T.MathUtils.smoothstep(c.blast, 0, 0.35)
      for (let i = 0; i < 6; i++) c.radii[i] = Math.max(0, c.radii[i] - 0.54 * dt)
      if (c.age >= 17) {
        if (this.idle) c.dispose()
        else {
          c.mesh.removeFromParent()
          this.idle = c
        }
      }
    }
    this.clouds = this.clouds.filter((c) => c.age < 17)
  }
  render(renderer: T.WebGLRenderer, world: T.Scene, camera: T.Camera) {
    if (this.clouds.length) {
      const { width, height } = renderer.domElement
      this.target.setSize(width, height)
      for (const c of this.clouds) c.material.uniforms.resolution.value.set(width, height)
      renderer.setRenderTarget(this.target)
      renderer.clear()
      renderer.render(world, camera)
      renderer.setRenderTarget(null)
      renderer.clear()
      renderer.render(this.plane, this.ortho)
      renderer.render(this.scene, camera)
    } else {
      renderer.clear()
      renderer.render(world, camera)
    }
  }
}
