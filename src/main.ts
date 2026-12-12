import './style.css'
import * as T from 'three'
import { area, solids } from './arena'
import { clamp, pi } from './geometry'
import { Game, modes } from './game'
import { gear } from './gear'
import { tick } from './physics'
import { enable, click } from './sound'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const canvas = el('game') as HTMLCanvasElement
const radar = (el('radar') as HTMLCanvasElement).getContext('2d')!
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
renderer.autoClear = false
const game = new Game()
const { world, camera, hands, lens, mist } = game
let active = false,
  started = false,
  tab = '',
  chosen = 0,
  size = 5,
  drag = false
let scale = 1
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.45) * scale)
  renderer.setSize(innerWidth, innerHeight, false)
  lens.aspect = camera.aspect = innerWidth / innerHeight
  lens.updateProjectionMatrix()
  camera.updateProjectionMatrix()
}
window.onresize = resize
resize()
function write(id: string, html: string) {
  const node = el(id)
  if (node.dataset.value !== html) {
    node.innerHTML = html
    node.dataset.value = html
  }
}
function drawMap() {
  const ctx = radar
  ctx.clearRect(0, 0, 380, 380)
  ctx.save()
  ctx.translate(190, 190)
  function circle(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * pi)
    ctx.fill()
  }
  circle(0, 0, 187, '#0c1925bc')
  for (let i = 0; i < 72; i++) {
    ctx.rotate(pi / 36)
    ctx.fillStyle = i % 9 ? '#ffffff66' : '#fff'
    ctx.fillRect(-1, -184, 2, i % 9 ? 5 : 10)
  }
  circle(0, 0, 170, '#192633')
  ctx.clip()
  ctx.scale(7.4, 7.4)
  ctx.fillStyle = '#67737a'
  ctx.fillRect(-18, -19, 36, 36)
  for (const { min, max } of solids) {
    if (max.y <= 0 || min.y > 2.1) continue
    ctx.fillStyle = max.y > 2 ? '#263542' : '#465562'
    ctx.fillRect(min.x, min.z, max.x - min.x, max.z - min.z)
    ctx.strokeStyle = '#b6c2c466'
    ctx.lineWidth = 0.14
    ctx.strokeRect(min.x, min.z, max.x - min.x, max.z - min.z)
  }
  circle(0, 0, 3.35, '#f8bf4580')
  ctx.fillStyle = '#ffe4a4'
  ctx.font = 'bold 4px Arial'
  ctx.fillText('A', -1.4, 1.5)
  for (const a of game.active()) {
    if (!game.practice && a.team !== game.team) continue
    circle(a.p.x, a.p.z, 0.85, a.team ? '#ff7352' : '#6fefff')
  }
  for (const c of mist.clouds) circle(c.center.x, c.center.z, 3, '#ffffff62')
  ctx.translate(game.player.p.x, game.player.p.z)
  ctx.rotate(-game.aim)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(-7, -12)
  ctx.lineTo(7, -12)
  ctx.fillStyle = '#fff5'
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(0, -2.08)
  ctx.lineTo(1.34, 1.37)
  ctx.lineTo(0, 0.8)
  ctx.lineTo(-1.34, 1.37)
  ctx.closePath()
  ctx.lineWidth = 0.42
  ctx.strokeStyle = '#152432'
  ctx.stroke()
  ctx.fillStyle = '#ffda49'
  ctx.fill()
  ctx.restore()
}
const stat = (n: string | number, label: string, tint = '') =>
  '<div class="' + tint + '"><strong>' + n + '</strong><small>' + label + '</small></div>'
function hud() {
  const g = game,
    a = g.player,
    t = Math.ceil(g.clock)
  const alive = (team: number) =>
    g.active().filter((b) => b.team === team).length + Number(g.team === team && a.hp > 0)
  const time = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
  write(
    'stats',
    g.mode === 0
      ? stat(g.kills, 'Kills') +
          stat(Math.round((g.heads * 100) / (g.kills || 1)) + '%', 'Headshots') +
          stat(Math.round((g.kills * 60) / Math.max(1, g.time)), 'KPM') +
          stat((g.ttk / (g.kills || 1)).toFixed(2) + 's', 'Avg TTK')
      : g.practice
        ? stat(g.shots, 'Shots') + stat(g.spray, 'String') + stat(Math.round(g.speed * 40), 'u/s')
        : stat(alive(0), 'Blue · ' + g.score[0], 'blue') +
          stat(time, 'Round ' + g.round) +
          stat(alive(1), 'Ember · ' + g.score[1], 'orange'),
  )
  write(
    'mission',
    g.practice ? '' : g.planted ? (g.team ? 'Protect relay A' : 'Disarm relay A') : 'Arm relay A',
  )
  write('place', area(a.p))
  write('mode', modes[g.mode])
  write('gear', g.current.name + ' &nbsp; / &nbsp; ' + g.current.kind)
  write(
    'count',
    g.id < 4
      ? '<strong>' +
          g.ammo[g.id] +
          '</strong><span>/ &nbsp;' +
          (g.practice ? '∞' : g.reserve[g.id]) +
          '</span>'
      : '<strong>' + (g.practice ? '∞' : '1') + '</strong>',
  )
  write('health', String(Math.ceil(a.hp)))
  write('armor', String(Math.ceil(a.armor)))
  write('cash', g.practice ? '' : '$ ' + g.cash)
  el('life').style.width = a.hp + '%'
  write(
    'belt',
    gear
      .map((_, i) =>
        g.owned[i]
          ? '<div class="slot ' +
            (g.id === i ? 'selected' : '') +
            '"><i class="icon i' +
            i +
            '"></i>' +
            (i + 1) +
            '</div>'
          : '',
      )
      .join(''),
  )
  write(
    'feed',
    g.feed
      .filter((m) => m.at > g.time - 5)
      .map((m) => '<div class="' + (m.team === g.team ? 'friend' : '') + '">' + m.msg + '</div>')
      .join(''),
  )
  write('outcome', g.result)
  const progress = Math.floor((100 * g.work) / (g.planted ? 5 : 2))
  write(
    'action',
    g.reload
      ? 'Reloading'
      : g.noticeTime > 0
        ? g.notice
        : g.action
          ? 'Hold E &nbsp; / &nbsp; ' + g.action + ' relay &nbsp; ' + progress + '%'
          : g.zoom && g.cooldown
            ? 'Cycling'
            : '',
  )
  el('scope').hidden = !g.zoom
  el('cross').hidden = !!g.zoom
  el('marker').hidden = g.marker <= 0
  el('marker').style.color = g.headshot ? '#ffb42e' : '#fff'
  el('white').style.opacity = String(Math.max(g.blink, Math.min(a.blind * 1.6, 1)))
  el('edges').style.boxShadow =
    a.hp && g.hurt ? 'inset 0 0 180px rgba(255,46,12,' + g.hurt * 1.8 + ')' : ''
  canvas.style.filter = g.zoom && g.speed > 0.8 ? 'blur(' + Math.min(5, g.speed * 1.1) + 'px)' : ''
  drawMap()
}
function pause() {
  active = false
  drag = false
  game.keys.clear()
  game.firing = false
  el('start').hidden = !!tab
  el('cta').textContent = started ? 'Resume' : game.practice ? 'Enter range' : 'Enter match'
}
function run() {
  enable()
  started = active = true
  tab = ''
  el('veil').hidden = el('start').hidden = true
  if (document.pointerLockElement !== canvas) {
    const fallback = () => {
      game.notify('Drag to look · Esc to pause')
      el('hint').textContent = 'Drag to look · Esc to pause'
    }
    try {
      canvas.requestPointerLock()?.catch(fallback)
    } catch {
      fallback()
    }
  }
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas) pause()
})
window.onblur = () => {
  if (document.pointerLockElement) document.exitPointerLock()
  pause()
}
el('play').onclick = run
canvas.onclick = () => {
  if (!active && !tab) run()
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onmousedown = (e) => {
  if (!active) return
  drag = true
  if (e.button === 0) {
    game.firing = game.id < 2
    game.fire()
  } else if (e.button === 2) {
    if (game.id === 2 && !game.reload) {
      game.zoom = (game.zoom + 1) % 3
      click()
    }
    if (game.id >= 5) game.launch(true)
  }
}
window.onmouseup = () => {
  game.firing = drag = false
}
document.onmousemove = (e) => {
  if (active && (document.pointerLockElement || drag))
    game.look(e.movementX, e.movementY, clamp(+input('sens').value, 0.05, 12))
}
canvas.onwheel = (e) => {
  if (!active) return
  let next = game.id
  do next = (next + (e.deltaY > 0 ? 1 : 7)) % 8
  while (!game.owned[next])
  game.switch(next)
}
function show(tabName: string) {
  tab = tabName
  if (document.pointerLockElement) document.exitPointerLock()
  pause()
  el('veil').hidden = !tab
  for (const section of document.querySelectorAll('section')) section.hidden = section.id !== tab
  for (const btn of document.querySelectorAll<HTMLElement>('[data-tab]'))
    btn.classList.toggle('chosen', btn.dataset.tab === tab)
  if (tab === 'shop') catalog()
  if (tab === 'match') choose()
}
el('close').onclick = () => show('')
el('settings').onclick = () => show('options')
el('modes').onclick = () => show('match')
el('buy').onclick = () => show('shop')
for (const btn of document.querySelectorAll<HTMLElement>('[data-tab]'))
  btn.onclick = () => show(btn.dataset.tab!)
window.onkeydown = (e) => {
  if (e.repeat) return
  const key = e.code
  if (key === 'Escape') {
    show('')
    return
  }
  if (e.target instanceof HTMLInputElement) return
  if (key === 'KeyB' || key === 'KeyM') {
    const next = key === 'KeyB' ? 'shop' : 'match'
    if (tab === next) run()
    else show(next)
    return
  }
  if (tab) return
  if (key === 'Enter' && !active) {
    run()
    return
  }
  if (!active) return
  game.keys.add(key)
  if (key === 'Space') {
    game.jump = true
    e.preventDefault()
  }
  if (/^Digit[1-8]$/.test(key)) game.switch(Number(key[5]) - 1)
  if (key === 'KeyQ') game.switch(game.last)
  if (key === 'KeyF') game.inspect = 1.36
  if (key === 'KeyR') game.load()
  if (key === 'KeyJ') game.launch(false, true)
}
window.onkeyup = (e) => game.keys.delete(e.code)
function choose() {
  const notes = [
    'Track moving drones. Improve first-hit time and precision.',
    'Join Blue. Reach relay A and hold E to disarm in 40 seconds.',
    'Join Ember. Arm the relay at A and hold the court.',
    'Trace patterns on the grid. Preview throws with infinite utility.',
  ]
  el('choices').replaceChildren(
    ...modes.map((name, i) => {
      const btn = document.createElement('button')
      btn.innerHTML = name + '<span>' + notes[i] + '</span>'
      btn.onclick = () => {
        chosen = i
        choose()
      }
      btn.classList.toggle('chosen', chosen === i)
      return btn
    }),
  )
  el('duo').classList.toggle('chosen', size === 2)
  el('squad').classList.toggle('chosen', size === 5)
}
el('duo').onclick = () => {
  size = 2
  choose()
}
el('squad').onclick = () => {
  size = 5
  choose()
}
el('begin').onclick = () => {
  game.start(chosen, size)
  run()
}
function catalog() {
  el('bank').textContent = game.practice ? 'Free practice' : '$ ' + game.cash
  if (game.result) {
    el('catalog').replaceChildren()
    el('info').textContent = 'Round over. Press B to return and shop in the next round.'
    return
  }
  el('info').textContent = 'Select an item to equip it. Press B to return.'
  el('catalog').replaceChildren(
    ...[...gear, { name: 'Shield', kind: 'Refill', cost: 600 }].map((g, i) => {
      const btn = document.createElement('button')
      btn.className = 'item' + (game.id === i ? ' chosen' : '')
      const owned = i === 8 ? game.player.armor >= 100 : game.owned[i]
      const cost = owned ? (i === 8 ? 'Full' : 'Equip') : game.practice ? 'Free' : '$' + g.cost
      btn.innerHTML =
        '<div>' + g.name + '<br><small>' + g.kind + '</small></div><b>' + cost + '</b>'
      btn.onclick = () => {
        const ok = game.buy(i)
        catalog()
        el('info').textContent = ok
          ? g.name + ' ready. Press B to return.'
          : i === 8 && owned
            ? 'Shield full'
            : 'Insufficient funds'
      }
      return btn
    }),
  )
}
el('sample').innerHTML = '<div class="sample">' + el('cross').innerHTML + '</div>'
const settings = ['sens', 'dpi', 'color', 'length', 'gap', 'width']
function prefs() {
  const style = document.documentElement.style
  style.setProperty('--cross', input('color').value)
  for (const [key, css] of [
    ['length', 'len'],
    ['gap', 'gap'],
    ['width', 'wide'],
  ])
    style.setProperty('--' + css, input(key).value + 'px')
  const cm =
    (360 * 2.54) /
    (0.022 * clamp(+input('sens').value, 0.05, 12) * Math.max(100, +input('dpi').value))
  el('cm').textContent =
    '0.022° base yaw  ·  ' + cm.toFixed(2) + ' cm per 360°  ·  1:1 CS2 sensitivity'
}
for (const key of settings) {
  const node = input(key)
  try {
    node.value = localStorage.getItem('sundial-' + key) || node.value
  } catch {}
  node.oninput = () => {
    prefs()
    try {
      localStorage.setItem('sundial-' + key, node.value)
    } catch {}
  }
}
prefs()

// Submit both render paths before play so the first shot and cloud reuse GPU programs.
function warmup() {
  const origin = new T.Vector3(0, 1, 0)
  game.fx.eject(origin, new T.Vector3())
  game.fx.spark(origin, 1)
  mist.add(new T.Vector3(), camera)
  mist.update(1)
  mist.render(renderer, world, camera)
  mist.update(20)
  game.fx.update(3)
  mist.render(renderer, world, camera)
  renderer.clearDepth()
  renderer.render(hands, lens)
}
warmup()
let last = performance.now(),
  acc = 0,
  frames = 0,
  stamp = last,
  refresh = 0
function render(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (active) {
    acc += dt
    while (acc >= tick) {
      game.simulate()
      acc -= tick
    }
  }
  game.view()
  mist.render(renderer, world, camera)
  if (!game.zoom) {
    renderer.clearDepth()
    renderer.render(hands, lens)
  }
  if (now - refresh > 32) {
    hud()
    refresh = now
  }
  frames++
  if (now - stamp > 1000) {
    const fps = Math.round((frames * 1000) / (now - stamp))
    write('perf', fps + ' FPS')
    if (active && fps < 53 && scale > 0.65) {
      scale -= 0.1
      resize()
    }
    frames = 0
    stamp = now
  }
}
hud()
renderer.setAnimationLoop(render)
