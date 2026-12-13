// Soft electric piano and a lightly swung rhythm section. Each entry is a
// bass root, a close right-hand voicing, and a few notes for the top line.
const changes = [
  [41, [57, 60, 64, 67], [72, 76, 79]], // Fmaj9
  [38, [53, 57, 60, 64], [76, 72]],
  [43, [58, 62, 65, 69], [74, 77, 81]],
  [36, [58, 62, 64, 69], [79]],
  [41, [57, 60, 64, 67], [76, 72]],
  [46, [57, 60, 62, 65], [74, 72, 69]],
  [40, [55, 58, 62, 65], [70, 74]],
  [33, [55, 58, 61, 64], [73]],
  [38, [53, 57, 60, 64], [74, 76, 77]],
  [36, [52, 55, 60, 64], [76, 72]],
  [34, [53, 57, 60, 62], [69, 72, 74]],
  [33, [52, 55, 61, 64], [76]],
  [38, [53, 57, 60, 64], [77, 74]],
  [43, [53, 57, 59, 64], [76, 74, 71]],
  [43, [53, 58, 62, 69], [70, 69]],
  [36, [52, 58, 62, 69], [67]],
]
const beat = 60 / 78
const hz = note => 440 * 2 ** ((note - 69) / 12)
let ctx, master, keys, rhythm, fx, noise, timer, muteTimer
let on = false, cursor = 0, nextTime = 0, foot = 0

function setup() {
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return false
  ctx = new Audio()
  const bus = (parent, volume) => {
    const g = ctx.createGain()
    g.gain.value = volume
    g.connect(parent)
    return g
  }
  master = bus(ctx.destination, 0)
  keys = bus(master, .62)
  rhythm = bus(master, .54)
  fx = bus(master, .56)

  // Send only the piano through a warm, short, filtered echo.
  const delay = ctx.createDelay(1)
  delay.delayTime.value = .75 * beat
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 1700
  const feedback = bus(delay, .16)
  keys.connect(delay)
  delay.connect(filter)
  filter.connect(feedback)
  filter.connect(bus(master, .09))

  noise = ctx.createBuffer(1, Math.ceil(.33 * ctx.sampleRate), ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  nextTime = ctx.currentTime + .06
  document.addEventListener('visibilitychange', sync)
  return true
}

function envelope(dest, t, gain, rise, length) {
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0, t)
  amp.gain.linearRampToValueAtTime(gain, t + rise)
  amp.gain.exponentialRampToValueAtTime(.00005, t + length)
  amp.connect(dest)
  return amp
}

function tone(dest, t, pitch, gain, length, end = pitch, rise = .012) {
  const o = ctx.createOscillator()
  o.frequency.setValueAtTime(pitch, t)
  if (end !== pitch) o.frequency.exponentialRampToValueAtTime(end, t + length * .62)
  o.connect(envelope(dest, t, gain, rise, length))
  o.start(t)
  o.stop(t + length + .01)
  return o
}

function piano(t, note, velocity, duration) {
  // A quiet second harmonic modulator quickly recedes into a sine tone.
  const f = hz(note)
  const body = tone(keys, t, f, velocity, duration, f, .022)
  const tine = ctx.createOscillator()
  tine.frequency.value = 2.002 * f
  tine.connect(envelope(body.frequency, t, f * .58, .012, .72))
  tine.start(t)
  tine.stop(t + .74)
}

function brush(dest, t, f, volume, length) {
  const src = ctx.createBufferSource()
  src.buffer = noise
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = f
  band.Q.value = .75
  src.connect(band)
  band.connect(envelope(dest, t, volume, .005, length))
  src.start(t)
  src.stop(t + length)
}

function arrange(index, t) {
  const bar = Math.floor(index / 8) % changes.length
  const n = index % 8
  const [bass, chord, phrase] = changes[bar]
  if (n === 0 || n === (bar % 2 ? 5 : 3)) {
    chord.forEach((note, i) => piano(t + i * .014, note, n ? .045 : .068, n ? 1.6 : 2.9))
  }
  // Leave the last few beats of each phrase uncluttered.
  if ([1, 4, 6].includes(n) && bar % 4 !== 3) {
    const note = phrase[n === 1 ? 0 : n === 4 ? 1 : 2]
    if (note) piano(t + .025, note, .069, 1.95)
  }
  if (n === 0 || n === 4) {
    const root = bass + (n && bar % 3 !== 0 ? (bar === 6 ? 6 : 7) : 0)
    tone(rhythm, t, hz(root), .165, 1.56, hz(root), .033)
    tone(rhythm, t, hz(root + 12), .034, .7, hz(root + 12), .024)
    tone(rhythm, t, 106, .092, .34, 47, .008)
  }
  if (n === 2 || n === 6) brush(rhythm, t, 1220, .054, .255)
  if (n % 2) brush(rhythm, t, 5340, n === 3 ? .025 : .014, .12)
}

// Schedule only a short distance ahead against the audio clock. If rendering
// stalls, continue the phrase from here without playing missed beats at once.
function fill() {
  const now = ctx.currentTime
  if (nextTime < now) nextTime = now + .025
  while (nextTime < now + .21) {
    arrange(cursor, nextTime)
    nextTime += beat * (cursor % 2 ? .45 : .55)
    cursor++
  }
}

function sync() {
  clearInterval(timer)
  clearTimeout(muteTimer)
  const active = on && !document.hidden
  const now = ctx.currentTime
  master.gain.cancelScheduledValues(now)
  master.gain.setTargetAtTime(active ? .56 : 0, now, .025)
  if (active) {
    ctx.resume().catch(() => { on = false; clearInterval(timer) })
    fill()
    timer = setInterval(fill, 75)
  } else if (document.hidden) {
    ctx.suspend().catch(() => {})
  } else {
    muteTimer = setTimeout(() => ctx.suspend().catch(() => {}), 125)
  }
}

export const sonic = {
  get enabled() { return on },
  toggle() {
    if (!ctx && !setup()) return false
    on = !on
    sync()
    return on
  },
  step() {
    if (!on || document.hidden) return
    const t = ctx.currentTime
    foot ^= 1
    brush(fx, t, foot ? 690 : 570, .074, .134)
    tone(fx, t, foot ? 135 : 122, .041, .135, 78, .005)
  },
  jump() {
    if (!on || document.hidden) return
    const t = ctx.currentTime
    tone(fx, t, 260, .067, .28, 482, .028)
    brush(fx, t, 970, .064, .23)
  },
  bell() {
    if (!on || document.hidden) return
    const t = ctx.currentTime
    for (const [i, note] of [72, 79, 84].entries()) {
      tone(fx, t + i * .083, hz(note), .105 - .016*i, 1.09)
    }
  },
}
