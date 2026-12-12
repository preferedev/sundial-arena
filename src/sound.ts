let ctx: AudioContext
let noise: AudioBuffer
let master: GainNode
export function enable() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.46
    master.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const channel = noise.getChannelData(0)
    for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1
  }
  void ctx.resume()
}
export function tone(
  freq: number,
  end: number,
  duration: number,
  volume = 0.15,
  hiss = false,
  delay = 0,
) {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.001, t)
  gain.gain.linearRampToValueAtTime(volume, t + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  gain.connect(master)
  const src = hiss ? ctx.createBufferSource() : ctx.createOscillator()
  let param: AudioParam
  if (src instanceof AudioBufferSourceNode) {
    src.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    src.connect(filter).connect(gain)
    param = filter.frequency
  } else {
    src.type = 'sine'
    src.connect(gain)
    param = src.frequency
  }
  param.setValueAtTime(freq, t)
  param.exponentialRampToValueAtTime(end, t + duration)
  src.start(t)
  src.stop(t + duration)
}
export function shot(id: number, vol = 1) {
  if (id === 4) {
    tone(2400, 150, 0.26, 0.48, true)
    return
  }
  const duration = [0.43, 0.23, 1.3, 0.62][id]
  const freq = [4800, 1150, 7800, 5100][id]
  tone(freq, 93, duration, vol * 1.25, true)
  tone(id === 1 ? 211 : 148, 31, duration * 0.81, vol * 0.74)
  tone(4700, 260, 0.11, 0.42 * vol, true, 0.03)
  tone(920, 120, duration, 0.25 * vol, true, 0.135)
  if (id === 2) tone(3100, 280, 0.29, 0.4, true, 0.65)
}
export function click() {
  tone(1600, 650, 0.12, 0.21, true)
  tone(930, 470, 0.065, 0.19, false, 0.056)
}
export function dink() {
  tone(2800, 2150, 0.26, 0.25)
  tone(4500, 3750, 0.16, 0.18)
}
