import * as T from 'three'
import { arena, inSite } from './arena'
import { clamp, pi, V, Vec, texture } from './geometry'
import {
  Body,
  body,
  clear,
  eye,
  fuse,
  hit,
  move,
  navigation,
  route,
  tick,
  toss,
  unit,
  wall,
} from './physics'
import { drift, drone, equipment, gear } from './gear'
import { Mist } from './mist'
import { Effects } from './effects'
import { click, dink, shot, tone } from './sound'

export const modes = ['Flick range', 'Relay retake', 'Relay attack', 'Field lab']
const names = ['Kite', 'Indigo', 'Haze', 'Pax', 'Reef', 'Echo', 'Lumen', 'Saffron', 'Sol']
const positions = [
  [-2, -1],
  [2.7, 1.5],
  [0.8, -5.1],
  [-5.8, 4.2],
  [5.8, -1],
  [-2.2, -9.4],
  [3.6, -11.1],
]
const allies = [
  [-2, 10.2],
  [2, 11.7],
  [4, 9.3],
  [-3, 8],
]
const canister = new T.DodecahedronGeometry(0.128, 0)
const canColors = [0x6df6db, 0xff5e24, 0xffff88].map(
  (color) => new T.MeshStandardMaterial({ color }),
)
function actor(scene: T.Scene, index: number, team: number) {
  const mesh = drone(scene, team)
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.53, 22),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.31,
      color: 0x35202a,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -pi / 2
  shadow.position.y = 0.016
  mesh.add(shadow)
  return {
    ...body(),
    team,
    mesh,
    name: names[index],
    home: new V(),
    cool: 0,
    phase: 0,
    first: -1,
    respawn: 0,
    work: 0,
  }
}
type Bot = ReturnType<typeof actor>
type Actor = Bot | Body
function board() {
  const map = texture((c) => {
    c.fillStyle = '#1d2d39'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 512; i += 16) {
      c.fillStyle = '#40545e'
      c.fillRect(i, 0, 1, 512)
      c.fillRect(0, i, 512, 1)
    }
    for (const id of [0, 1]) {
      const x = id ? 384 : 128
      c.textAlign = 'center'
      c.font = 'bold 17px Arial'
      c.fillStyle = '#fff'
      c.fillText(gear[id].name.toUpperCase(), x, 92)
      for (let j = 0; j < gear[id].mag; j++) {
        const [a, b] = drift(id, j)
        c.beginPath()
        c.arc(x + a * 1850, 280 - b * 1850, 4, 0, 2 * pi)
        c.fillStyle = j === 0 ? '#ff7050' : '#6affda'
        c.fill()
      }
    }
  })
  return new T.Mesh(new T.PlaneGeometry(5, 5), new T.MeshBasicMaterial({ map }))
}
export class Game {
  world = new T.Scene()
  camera = new T.PerspectiveCamera(69, 1, 0.035, 135)
  hands = new T.Scene()
  lens = new T.PerspectiveCamera(60, 1, 0.01, 5)
  models = gear.map((_, id) => equipment(this.hands, id))
  flash = new T.Mesh(new T.OctahedronGeometry(0.084), new T.MeshBasicMaterial({ color: 0xffdf77 }))
  mist = new Mist()
  fx = new Effects(this.world)
  bots: Bot[] = []
  player = body()
  keys = new Set<string>()
  mode = 0
  size = 5
  team = 0
  aim = 0
  pitch = 0
  zoom = 0
  id = 0
  last = 3
  ammo: number[] = []
  reserve: number[] = []
  owned: boolean[] = []
  cash = 5400
  time = 0
  clock = 0
  beep = 0
  round = 1
  score = [0, 0]
  planted = false
  relay = new T.Mesh(
    new T.CylinderGeometry(0.27, 0.31, 0.46, 12),
    new T.MeshStandardMaterial({ color: 0xff7028, emissive: 0xff2211 }),
  )
  target = board()
  work = 0
  result = ''
  pauseTime = 0
  kills = 0
  heads = 0
  ttk = 0
  shots = 0
  hits = 0
  feed: { msg: string; at: number; team: number }[] = []
  projectiles: { p: Vec; v: Vec; life: number; id: number; mesh: T.Mesh }[] = []
  cooldown = 0
  reload = 0
  recoil = 0
  spray = 0
  quiet = 0
  swap = 0
  inspect = 0
  firing = false
  jump = false
  hurt = 0
  blink = 0
  marker = 0
  headshot = false
  step = 0
  notice = ''
  noticeTime = 0
  get practice() {
    return this.mode === 0 || this.mode === 3
  }
  get speed() {
    return Math.hypot(this.player.v.x, this.player.v.z)
  }
  get current() {
    return gear[this.id]
  }
  get action() {
    if (this.practice || !this.player.hp || this.result) return ''
    if (this.team === 1 && !this.planted && inSite(this.player.p)) return 'Arm'
    if (!this.team && this.planted && this.player.p.distanceTo(this.relay.position) < 2)
      return 'Disarm'
    return ''
  }
  constructor() {
    arena(this.world)
    navigation()
    this.world.add(this.target, this.relay)
    this.target.position.set(0, 2.5, -6)
    this.hands.add(new T.HemisphereLight(0xfffaf4, 0x99b4cb, 1.95), this.flash)
    const sun = new T.DirectionalLight(0xffedd2, 2.1)
    sun.position.set(-3, 5, -1)
    this.hands.add(sun)
    const rim = new T.DirectionalLight(0x9eeaff, 1)
    rim.position.set(2, 0, 1)
    this.hands.add(rim)
    this.start(0, 5)
  }
  start(mode: number, size: number) {
    this.mode = mode
    this.size = size
    this.team = mode === 2 ? 1 : 0
    this.kills = this.heads = this.ttk = this.shots = this.hits = this.time = 0
    this.round = 1
    this.score = [0, 0]
    this.cash = 5400
    this.reset()
  }
  reset() {
    this.player = body(new V(0, 0, 10.5))
    this.aim = 0
    this.pitch = 0.032
    this.planted = this.mode === 1
    this.relay.visible = this.planted
    this.relay.position.set(0, 0.24, 0)
    this.clock = this.planted ? 40 : 90
    this.beep = this.work = this.pauseTime = this.inspect = this.noticeTime = 0
    this.reload = this.swap = this.spray = this.cooldown = this.zoom = this.recoil = 0
    this.hurt = this.blink = this.marker = this.quiet = 0
    this.result = ''
    this.id = 0
    this.last = 3
    this.firing = this.jump = false
    this.ammo = gear.map((g) => g.mag)
    this.reserve = this.ammo.map((n) => n * 3)
    this.owned = gear.map((_, i) => this.practice || [0, 3, 4, 5].includes(i))
    this.feed = []
    for (const ball of this.projectiles) ball.mesh.removeFromParent()
    this.projectiles = []
    this.mist.update(20)
    this.fx.update(10)
    this.fx.holes.forEach((m) => m.removeFromParent())
    this.fx.holes = []
    this.target.visible = this.mode === 3
    for (const a of this.bots) a.mesh.visible = false
    const count = this.practice ? (this.mode === 0 ? 5 : 0) : this.size * 2 - 1
    for (let i = 0; i < count; i++) {
      const enemy = this.practice || i < this.size
      const team = enemy ? 1 - this.team : this.team
      let a = this.bots[i]
      if (!a || a.team !== team) {
        if (a) {
          a.mesh.removeFromParent()
          a.mesh.traverse((o) => {
            if (o instanceof T.Mesh) o.geometry.dispose()
          })
        }
        a = this.bots[i] = actor(this.world, i, team)
      }
      const [x, z] = enemy ? positions[i] : allies[i - this.size]
      a.home.set(x, 0, z)
      this.spawn(a, i)
    }
    for (const a of this.bots.slice(count)) a.hp = 0
    this.view()
  }
  spawn(a: Bot, i: number) {
    Object.assign(a, body(a.home.clone()))
    a.phase = i * 1.81
    a.cool = 1 + i * 0.28
    a.first = -1
    a.work = 0
    a.mesh.visible = true
    a.mesh.position.copy(a.p)
    a.mesh.rotation.y = 0
  }
  notify(msg: string) {
    this.notice = msg
    this.noticeTime = 1.6
  }
  buy(id: number) {
    if (this.result) return false
    if (this.owned[id]) {
      this.switch(id)
      return true
    }
    const cost = id === 8 ? 600 : gear[id].cost
    if (this.cash < cost && !this.practice) return false
    if (id === 8) {
      if (this.player.armor >= 100) return false
      this.player.armor = 100
    } else {
      this.owned[id] = true
      this.ammo[id] = gear[id].mag
      this.switch(id)
    }
    if (!this.practice) this.cash -= cost
    click()
    return true
  }
  switch(id: number) {
    if (!this.owned[id] || id === this.id) return
    this.last = this.id
    this.id = id
    this.reload = this.zoom = this.spray = this.inspect = 0
    this.swap = 0.28
    this.cooldown = 0.19
    this.firing = false
    click()
  }
  load() {
    if (
      this.id >= 4 ||
      this.reload ||
      this.ammo[this.id] === this.current.mag ||
      !this.reserve[this.id]
    )
      return
    this.reload = this.id === 2 ? 2.24 : 1.68
    this.inspect = this.zoom = 0
    click()
  }
  look(dx: number, dy: number, sensitivity: number) {
    const scale = (sensitivity * 0.022 * pi) / 180 / [1, 2.9, 6.7][this.zoom]
    this.aim -= dx * scale
    this.pitch = clamp(this.pitch - dy * scale, -1.52, 1.52)
    this.updateCamera()
  }
  updateCamera() {
    this.camera.position.copy(eye(this.player))
    this.camera.rotation.set(this.pitch + this.recoil, this.aim, 0, 'YXZ')
  }
  direction() {
    return this.camera.getWorldDirection(new V())
  }
  launch(underhand = false, jump = false) {
    if (this.id < 5 || this.cooldown || this.result || !this.player.hp) return
    if (jump) this.jump = true
    const p = eye(this.player),
      v = this.throwVelocity(underhand, jump)
    const mesh = new T.Mesh(canister, canColors[this.id - 5])
    mesh.position.copy(p)
    this.world.add(mesh)
    this.projectiles.push({ p, v, id: this.id, mesh, life: fuse })
    click()
    this.cooldown = 0.55
    this.swap = 0.33
    if (this.mode !== 3) {
      this.owned[this.id] = false
      this.switch(this.owned[this.last] ? this.last : 0)
    }
  }
  throwVelocity(soft = false, jump = false) {
    const v = this.direction()
      .multiplyScalar(soft ? 5.4 : 13.4)
      .add(this.player.v)
    v.y += (soft ? 1.7 : 3.1) + (jump && this.player.ground ? 7.35 : 0)
    return v
  }
  detonate(p: Vec, id: number) {
    if (id === 5) {
      this.mist.add(p, this.camera)
      tone(4200, 900, 1.9, 0.45, true)
      if (this.mode === 0) this.owned[5] = true
      return
    }
    this.fx.spark(p, 42, 0.098)
    tone(3800, 56, 1.1, 1.4, true)
    tone(108, 26, 1, 0.92)
    if (id === 6) for (const c of this.mist.clouds) if (c.center.distanceTo(p) < 5.4) c.blast = 1.57
    for (const a of [this.player, ...this.active()]) {
      const e = eye(a),
        d = e.distanceTo(p)
      if (!a.hp || !clear(e, p)) continue
      if (id === 6 && d < 5.7 && (a !== this.player || !this.practice))
        this.damage(a, (5.7 - d) * 19, this.player, 'Nova')
      if (id === 7 && d < 19) {
        const facing = a === this.player ? this.direction().dot(p.clone().sub(e).normalize()) : 1
        a.blind = (0.28 + Math.max(0, facing) * 2.78) * (1 - d / 20)
        if (a === this.player) tone(3850, 3100, a.blind + 0.55, 0.09)
      }
    }
    if (this.mode === 0) this.owned[id] = true
  }
  active() {
    return this.bots.filter((a) => a.hp > 0 && a.mesh.visible)
  }
  damage(a: Actor, amount: number, by: Actor, label: string, head = false) {
    if (a.hp <= 0 || this.result) return
    if ('first' in a && a.first < 0) a.first = this.time
    const soak = Math.min(a.armor, amount * 0.18)
    a.armor -= soak
    a.hp = Math.max(0, a.hp - amount + soak * 0.42)
    if (a === this.player) this.hurt = 0.47
    if (!a.hp) {
      const team = 'team' in by ? by.team : this.team
      const enemy = ('team' in a ? a.team : this.team) !== team
      if ('mesh' in a) {
        a.mesh.visible = false
        a.respawn = this.time + 1.18
        if (by === this.player && enemy) {
          this.kills++
          this.heads += Number(head)
          this.ttk += this.time - a.first
          if (!this.practice) this.cash += 300
          tone(584, 1168, 0.18, 0.17)
        }
      }
      const msg = [
        'name' in by ? by.name : 'You',
        head ? '◆ ' + label : label,
        'name' in a ? a.name : 'You',
      ].join('  /  ')
      this.feed.unshift({ msg, at: this.time, team })
      this.feed.length = Math.min(4, this.feed.length)
      if (a === this.player) this.finish(1 - this.team, 'Eliminated')
    }
  }
  fire() {
    if (this.result || !this.player.hp || this.cooldown || this.reload) return
    if (this.id >= 5) {
      this.launch()
      return
    }
    if (this.id !== 4 && !this.ammo[this.id]) {
      this.load()
      return
    }
    this.updateCamera()
    this.inspect = 0
    const { id, current: g, player } = this
    if (id !== 4) this.ammo[id]--
    const moving = (this.speed * unit) / (this.zoom ? 100 : g.speed)
    const spread =
      (!player.ground ? 0.086 : moving > 0.32 ? moving * 0.052 : 0) +
      (id === 2 && !this.zoom ? 0.05 : 0) +
      (id === 3 && this.quiet < 0.59 ? this.spray * 0.009 : 0)
    const [dx, dy] = drift(id, this.spray)
    const ray = new T.Ray(
      eye(player),
      new V(dx + (Math.random() - 0.5) * spread, dy + (Math.random() - 0.5) * spread, -1)
        .normalize()
        .applyQuaternion(this.camera.quaternion),
    )
    const block = wall(ray, id === 4 ? 2.1 : 85)
    let distance = block.distance,
      mult = 0,
      victim: Bot | undefined
    if (this.target.visible) {
      const p = ray.intersectPlane(new T.Plane(new V(0, 0, 1), 6), new V())
      if (p && Math.abs(p.x) < 2.5 && p.y >= 0 && p.y < 5 && p.distanceTo(ray.origin) < distance) {
        distance = p.distanceTo(ray.origin)
        block.normal.set(0, 0, 1)
      }
    }
    for (const a of this.active()) {
      const impact = hit(ray, a, distance)
      if (impact.mult) {
        distance = impact.distance
        mult = impact.mult
        victim = a
      }
    }
    const end = ray.at(distance, new V())
    this.shots++
    if (victim && victim.team !== this.team) {
      this.hits++
      this.headshot = mult === 4
      this.marker = 0.19
      this.fx.spark(end, this.headshot ? 13 : 3)
      if (this.headshot) dink()
      this.damage(victim, g.power * mult, player, g.name, this.headshot)
    } else if (!victim && block.normal.lengthSq()) this.fx.mark(end, block.normal)
    if (id !== 4) {
      const offset = (x: number, y: number, z: number) =>
        new V(x, y, z).applyQuaternion(this.camera.quaternion)
      this.fx.streak(ray.origin.clone().add(offset(0.16, -0.13, -0.68)), end)
      this.fx.eject(ray.origin.clone().add(offset(0.24, -0.13, -0.45)), offset(2, 2, -0.32))
      this.mist.carve(ray, distance)
    }
    this.cooldown = g.period
    this.recoil += g.kick
    this.quiet = 0
    this.spray++
    shot(id)
    if (id >= 2) this.firing = false
  }
  finish(winner: number, msg: string) {
    if (this.result) return
    this.result = msg
    this.score[winner]++
    this.cash = Math.min(16000, this.cash + (winner === this.team ? 2900 : 1750))
    this.pauseTime = 3.3
    this.firing = false
    tone(winner === this.team ? 550 : 240, winner === this.team ? 880 : 110, 0.72)
  }
  objective() {
    this.clock -= tick
    if (this.clock <= 0) {
      if (this.planted) {
        this.blink = 1
        tone(98, 22, 1.5, 0.95)
      }
      this.finish(this.planted ? 1 : 0, this.planted ? 'Relay overloaded' : 'Time expired')
      return
    }
    if (this.planted) {
      this.beep -= tick
      if (this.beep <= 0) {
        this.beep = 0.135 + this.clock * 0.021
        tone(995, 982, 0.143, 0.16)
      }
      this.relay.material.emissiveIntensity = this.beep < 0.096 ? 2 : 0.35
    }
    if (this.action && this.keys.has('KeyE')) {
      this.work += tick
      if (this.work >= (this.planted ? 5 : 2)) {
        if (this.planted) this.finish(0, 'Relay secured')
        else {
          this.planted = true
          this.clock = 40
          this.relay.visible = true
          this.relay.position.copy(this.player.p)
          this.relay.position.y += 0.24
          this.work = 0
          this.cash += 300
          click()
        }
      }
    } else this.work = 0
    if (!this.active().some((a) => a.team !== this.team) && (!this.planted || this.team === 1)) {
      this.finish(this.team, 'Court secured')
    }
  }
  think(a: Bot) {
    const p = eye(a)
    const e = eye(this.player)
    a.phase += tick
    a.cool -= tick
    a.blind = Math.max(0, a.blind - tick)
    let target: Actor | undefined
    let dist = Infinity
    if (!this.practice && !a.blind) {
      for (const other of [this.player, ...this.active()]) {
        if (('team' in other ? other.team : this.team) === a.team) continue
        const q = eye(other),
          d = p.distanceTo(q)
        if (d < dist && clear(p, q) && !this.mist.obscures(p, q)) {
          dist = d
          target = other
        }
      }
    }
    const goal = target ? eye(target) : e
    const dir = goal.clone().sub(p).normalize()
    a.mesh.rotation.y = Math.atan2(dir.x, dir.z)
    const side = Math.sin(a.phase * 2.15) > 0.1 ? 1 : -1
    let wish = new V(dir.z * side, 0, -dir.x * side)
    const guard = this.planted && a.team === 0
    if (
      guard &&
      a.p.distanceTo(this.relay.position) < 1.72 &&
      !this.practice &&
      a.team !== this.team
    ) {
      wish.set(0, 0, 0)
      a.work += tick
      if (a.work > 5) this.finish(0, 'Relay disarmed')
    } else {
      a.work = 0
      if (!this.practice && (!target || guard) && !inSite(a.p)) {
        wish = route(a.p)
      } else if (guard && a.team !== this.team) wish = this.relay.position.clone().sub(a.p)
      else if (a.p.distanceTo(a.home) > 2.1 && this.practice) wish = a.home.clone().sub(a.p)
    }
    if (target && a.cool <= 0 && !a.blind && !a.work) {
      const start = p.clone().add(new V(0, -0.18, 0))
      const end = goal.clone().add(new V(0, -0.25, 0))
      if (Math.random() < 0.47) this.damage(target, 12 + Math.random() * 8, a, 'Pulse')
      else end.x += side * 1.2
      this.fx.streak(start, end)
      shot(a.team, 0.21)
      a.cool = 0.44 + Math.random() * 0.61
    }
    move(a, wish, this.practice ? 85 : 110)
    a.mesh.position.copy(a.p)
    a.mesh.rotation.z = Math.sin(a.phase * 8) * 0.034
  }
  simulate() {
    if (this.result) {
      this.pauseTime -= tick
      if (this.pauseTime <= 0) {
        this.round++
        this.reset()
      }
      return
    }
    const { player: a, keys } = this
    this.time += tick
    this.quiet += tick
    this.hurt = Math.max(0, this.hurt - tick)
    this.blink = Math.max(0, this.blink - tick)
    this.marker = Math.max(0, this.marker - tick)
    this.noticeTime = Math.max(0, this.noticeTime - tick)
    this.cooldown = Math.max(0, this.cooldown - tick)
    this.swap = Math.max(0, this.swap - tick)
    this.inspect = Math.max(0, this.inspect - tick)
    this.recoil *= Math.exp(-tick * 12)
    a.blind = Math.max(0, a.blind - tick)
    if (this.quiet > (this.id === 3 ? 0.59 : 0.31)) this.spray = 0
    if (this.reload) {
      this.reload = Math.max(0, this.reload - tick)
      if (!this.reload) {
        const n = Math.min(this.current.mag - this.ammo[this.id], this.reserve[this.id])
        this.ammo[this.id] += n
        if (!this.practice) this.reserve[this.id] -= n
        click()
      }
    }
    const wish = new V(
      +keys.has('KeyD') - +keys.has('KeyA'),
      0,
      +keys.has('KeyS') - +keys.has('KeyW'),
    ).applyAxisAngle(new V(0, 1, 0), this.aim)
    const walking = keys.has('ShiftLeft') || keys.has('ShiftRight')
    move(
      a,
      wish,
      this.zoom ? 100 : this.current.speed,
      walking,
      keys.has('ControlLeft') || keys.has('KeyC'),
      this.jump || keys.has('Space'),
    )
    this.jump = false
    this.step += this.speed * tick
    if (this.step > 1.97 && a.ground) {
      if (!walking && a.duck < 0.3) tone(a.p.y > 0.5 ? 970 : 420, 83, 0.18, 0.36, true)
      this.step = 0
    }
    this.updateCamera()
    if (this.firing) this.fire()
    this.bots.forEach((bot, i) => {
      if (bot.hp && bot.mesh.visible) this.think(bot)
      else if (this.mode === 0 && i < 5 && bot.respawn <= this.time) this.spawn(bot, i)
    })
    for (const ball of this.projectiles) {
      if (toss(ball.p, ball.v, tick)) tone(1430, 730, 0.13, 0.13)
      ball.mesh.position.copy(ball.p)
      ball.mesh.rotation.y += tick * 12
      ball.life -= tick
      if (ball.life <= 0) {
        ball.mesh.removeFromParent()
        this.detonate(ball.p, ball.id)
      }
    }
    this.projectiles = this.projectiles.filter((b) => b.life > 0)
    this.fx.update(tick)
    this.mist.update(tick)
    if (!this.practice) this.objective()
  }
  view() {
    this.updateCamera()
    this.camera.fov = [69, 25, 10][this.zoom]
    this.camera.updateProjectionMatrix()
    this.fx.path.visible = false
    if (this.mode === 3 && this.id >= 5) this.fx.preview(eye(this.player), this.throwVelocity())
    const bob = Math.min(this.speed / 6, 1) * 0.009
    const drop =
      Math.sin((this.swap / 0.33) * pi) * 0.22 +
      (this.reload ? Math.sin((this.reload * pi) / 2.3) * 0.19 : 0)
    const flip = this.inspect ? Math.sin((this.inspect * pi) / 1.36) : 0
    this.models.forEach((model, i) => (model.visible = i === this.id && !this.zoom))
    const model = this.models[this.id]
    const bolt = this.id === 2 && this.cooldown ? Math.sin((this.cooldown / 1.34) * pi) : 0
    model.position.set(
      0.233 + Math.cos(this.time * 8) * bob - flip * 0.14,
      -0.196 - drop + Math.sin(this.time * 16) * bob + flip * 0.08,
      -0.432 + this.recoil * 1.2 + bolt * 0.068,
    )
    if (this.id === 2) {
      model.position.z -= 0.12
      model.position.y -= 0.088
    }
    model.rotation.set(
      0.057 + this.recoil * 4 - bolt * 0.25,
      0.158 + flip * 0.66,
      -0.092 -
        this.reload * 0.3 +
        bolt * 0.34 +
        (this.id === 4 ? (this.inspect / 1.36) * 2 * pi : flip * 0.69),
    )
    this.flash.visible = this.quiet < 0.046 && this.id < 4 && !this.zoom && this.spray > 0
    if (this.flash.visible) {
      model.updateMatrix()
      this.flash.position
        .set(0, 0.005, -[0.69, 0.69, 0.88, 0.22][this.id])
        .applyMatrix4(model.matrix)
    }
  }
}
