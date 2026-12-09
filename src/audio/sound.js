const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

function gain(ctx, output, initial) {
  const node = ctx.createGain()
  node.gain.value = initial
  node.connect(output)
  return node
}
function filter(ctx, output, type, hz, q) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = hz
  node.Q.value = q
  node.connect(output)
  return node
}
function tone(ctx, output, type, hz) {
  const node = ctx.createOscillator()
  node.type = type
  node.frequency.value = hz
  node.connect(output)
  node.start()
  return node
}
function glide(param, value, now, time = 0.065) {
  param.setTargetAtTime(value, now, time)
}

export function createSound() {
  let engine, context, active = false, volume = 0.68, slip = 0
  let lastImpact = -1

  function setup(ctx) {
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.knee.value = 8
    limiter.ratio.value = 6
    limiter.connect(ctx.destination)
    const master = gain(ctx, limiter, 0)
    const motor = gain(ctx, master, 0)
    const harmonic = gain(ctx, motor, 0)
    const motorFilter = filter(ctx, motor, 'lowpass', 1100, 0.7)
    const fundamental = tone(ctx, motorFilter, 'triangle', 65)
    const whine = tone(ctx, harmonic, 'sine', 360)
    const rumble = gain(ctx, master, 0)
    const sub = tone(ctx, rumble, 'sine', 38)

    // One looping noise buffer feeds road, tire, wind, and impact bands.
    const length = ctx.sampleRate * 3
    const noise = ctx.createBuffer(1, length, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    const wind = gain(ctx, master, 0)
    const windFilter = filter(ctx, wind, 'lowpass', 600, 0.5)
    source.connect(filter(ctx, windFilter, 'highpass', 190, 0.5))
    const road = gain(ctx, master, 0)
    source.connect(filter(ctx, road, 'bandpass', 180, 0.6))
    const tire = gain(ctx, master, 0)
    const tireFilter = filter(ctx, tire, 'bandpass', 1900, 3.8)
    source.connect(tireFilter)
    const squeak = gain(ctx, tire, 0.12)
    const squealTone = tone(ctx, squeak, 'triangle', 900)
    const crunch = gain(ctx, master, 0)
    source.connect(filter(ctx, crunch, 'lowpass', 2400, 0.8))
    const thump = gain(ctx, master, 0)
    const thumpTone = tone(ctx, thump, 'sine', 65)
    source.start()
    return { master, motor, harmonic, motorFilter, fundamental, whine, rumble, sub, wind,
      windFilter, road, tire, tireFilter, squealTone, crunch, thump, thumpTone }
  }
  function start() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    if (!context) {
      context = new Audio({ latencyHint: 'interactive' })
      engine = setup(context)
    }
    active = true
    if (context.state !== 'running') context.resume().catch(() => {})
    glide(engine.master.gain, volume, context.currentTime, 0.04)
  }
  function suspend() {
    active = false
    if (context && engine) {
      glide(engine.master.gain, 0, context.currentTime, 0.015)
      // Fade before suspending. Reopening a menu quickly cancels this suspension.
      setTimeout(() => { if (!active && context.state === 'running') context.suspend().catch(() => {}) }, 85)
    }
  }
  function setVolume(next) {
    if (!Number.isFinite(next)) return
    volume = clamp(next, 0, 1)
    if (active && engine) glide(engine.master.gain, volume, context.currentTime)
  }
  function update(dt, speed, rpm, input) {
    if (!active || !engine || context.state !== 'running') return
    const now = context.currentTime
    const velocity = Math.abs(speed)
    const rev = clamp(Math.abs(rpm) / 8500, 0, 1.4)
    const load = clamp(input.throttle, 0, 1)
    const windSpeed = clamp(velocity / 185, 0, 1.3)
    const targetSlip = clamp((input.handbrake ? 0.85 : 0) + Math.abs(input.steer) * velocity / 85 - 0.43, 0, 1) * clamp(velocity / 30, 0, 1)
    slip += (targetSlip - slip) * (1 - Math.exp(-Math.max(0, dt) * 9))
    const pitch = 36 + 210 * rev
    glide(engine.fundamental.frequency, pitch, now)
    glide(engine.whine.frequency, pitch * (4.5 + load * 0.16), now)
    glide(engine.harmonic.gain, 0.06 + load * 0.19, now)
    glide(engine.motor.gain, 0.024 + rev * 0.075 + load * 0.075, now)
    glide(engine.motorFilter.frequency, 380 + 1600 * rev + load * 520, now)
    glide(engine.sub.frequency, 34 + rev * 47, now)
    glide(engine.rumble.gain, 0.015 + load * 0.062, now)
    glide(engine.wind.gain, 0.34 * windSpeed * windSpeed, now, 0.22)
    glide(engine.windFilter.frequency, 560 + 1900 * windSpeed, now, 0.24)
    glide(engine.road.gain, Math.min(0.11, velocity * 0.002), now)
    glide(engine.tire.gain, slip * 0.38, now, 0.045)
    glide(engine.tireFilter.frequency, 1500 + slip * 950, now)
    glide(engine.squealTone.frequency, 830 + slip * 570, now)
  }
  function impact(intensity) {
    if (!active || !engine || context.state !== 'running') return
    const now = context.currentTime
    const force = clamp(intensity, 0, 1)
    if (force < 0.035 || now - lastImpact < 0.09) return
    lastImpact = now
    engine.thumpTone.frequency.cancelScheduledValues(now)
    engine.thumpTone.frequency.setValueAtTime(78 + force * 42, now)
    engine.thumpTone.frequency.exponentialRampToValueAtTime(32, now + 0.18)
    for (const node of [engine.crunch, engine.thump]) {
      const level = node === engine.thump ? 0.52 : 0.43
      node.gain.cancelScheduledValues(now)
      node.gain.setValueAtTime(0.001, now)
      node.gain.linearRampToValueAtTime(force * level, now + 0.004)
      node.gain.exponentialRampToValueAtTime(0.0001, now + 0.1 + force * 0.23)
    }
  }
  return { start, suspend, setVolume, update, impact }
}
