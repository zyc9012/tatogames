import type { Cue } from './simulation/match.ts'
import { Random } from './simulation/random.ts'

const volume = 0.5
// Sixteenth notes at 100 beats a minute, in seconds, with every second one played late.
const tick = 60 / 100 / 4
const swing = 0.18
const bars = 8

// Bass note and chord for each bar, as MIDI numbers.
const harmony = [
  [38, [60, 65, 69]], [38, [60, 64, 69]], [43, [58, 62, 65]], [45, [59, 62, 67]],
  [38, [60, 65, 69]], [41, [60, 64, 69]], [46, [58, 62, 69]], [45, [61, 64, 67]],
] as const
const kicks = [0, 6, 10]
const bassline = [[0, 0], [3, 12], [6, 0], [10, 7], [13, 10]] as const

const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12)

// A short tune for this court, drawn once from a D minor pentatonic scale. The second
// half answers the first by repeating its rhythm.
function compose() {
  const random = new Random(2026)
  const scale = [62, 65, 67, 69, 72, 74, 77]
  const tune: { at: number; note: number }[] = []
  let step = 3

  for (let bar = 0; bar < 4; bar++) {
    for (let at = 0; at < 16; at += 1 + Math.floor(random.next() * 4)) {
      if (random.next() < 0.36) continue
      step = Math.min(scale.length - 1, Math.max(0, step + Math.round(random.between(-2.2, 2.2))))
      const answer = Math.min(scale.length - 1, Math.max(0, step + (bar % 2 ? -1 : 1)))
      tune.push({ at: bar * 16 + at, note: scale[step]! }, { at: (bar + 4) * 16 + at, note: scale[answer]! })
    }
  }
  return tune
}

function mixer(ctx: AudioContext) {
  const master = ctx.createGain()
  master.gain.value = volume
  const limiter = ctx.createDynamicsCompressor()
  master.connect(limiter).connect(ctx.destination)

  const music = ctx.createGain()
  music.gain.value = 0
  music.connect(master)

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  // The crowd is filtered noise that swells with the play.
  const murmur = ctx.createBufferSource()
  murmur.buffer = noise
  murmur.loop = true
  const voices = ctx.createBiquadFilter()
  voices.type = 'bandpass'
  voices.frequency.value = 620
  voices.Q.value = 0.7
  const crowd = ctx.createGain()
  crowd.gain.value = 0
  murmur.connect(voices).connect(crowd).connect(master)
  murmur.start()

  return { ctx, master, music, noise, crowd, voices }
}

let audio: ReturnType<typeof mixer> | undefined
let next = 0
let position = 0
let timer: ReturnType<typeof setInterval> | undefined
const tune = compose()

function tone(out: AudioNode, type: OscillatorType, from: number, to: number, at: number, length: number, level: number) {
  const { ctx } = audio!
  const voice = ctx.createOscillator()
  const gain = ctx.createGain()
  voice.type = type
  voice.frequency.setValueAtTime(from, at)
  if (to !== from) voice.frequency.exponentialRampToValueAtTime(to, at + length)
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(level, at + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0008, at + length)
  voice.connect(gain).connect(out)
  voice.start(at)
  voice.stop(at + length + 0.02)
}

function hiss(out: AudioNode, type: BiquadFilterType, from: number, to: number, at: number, length: number, level: number, q = 0.8) {
  const { ctx, noise } = audio!
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, at)
  filter.frequency.exponentialRampToValueAtTime(to, at + length)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(level, at)
  gain.gain.exponentialRampToValueAtTime(0.0008, at + length)
  source.connect(filter).connect(gain).connect(out)
  source.start(at, Math.random())
  source.stop(at + length + 0.02)
}

// Schedules the band a quarter of a second ahead, so a busy frame never drops a beat.
function schedule() {
  if (!audio) return
  const { ctx, music } = audio
  if (next < ctx.currentTime) next = ctx.currentTime + 0.05

  while (next < ctx.currentTime + 0.25) {
    const step = position % 16
    const bar = Math.floor(position / 16) % bars
    const at = next + (step % 2 ? tick * swing : 0)
    const [root, chord] = harmony[bar]!

    if (kicks.includes(step) && !(step === 6 && bar % 2)) tone(music, 'sine', 140, 44, at, 0.2, 0.75)
    if (step === 4 || step === 12) {
      hiss(music, 'bandpass', 1900, 1500, at, 0.16, 0.42)
      tone(music, 'triangle', 210, 150, at, 0.09, 0.22)
    }
    hiss(music, 'highpass', 7600, 8200, at, step % 4 === 2 ? 0.1 : 0.035, step % 4 === 2 ? 0.13 : 0.075)

    for (const [when, up] of bassline) if (when === step) tone(music, 'triangle', pitch(root + up), pitch(root + up), at, tick * 2.4, 0.46)
    if (step === 2 || step === 7 || (step === 14 && bar % 2)) for (const note of chord) tone(music, 'triangle', pitch(note), pitch(note), at, 0.19, 0.095)

    for (const { at: when, note } of tune) {
      if (when !== bar * 16 + step) continue
      tone(music, 'sine', pitch(note + 12), pitch(note + 12), at, 0.42, 0.15)
      tone(music, 'sine', pitch(note + 36), pitch(note + 36), at, 0.07, 0.05)
    }

    next += tick
    position = (position + 1) % (bars * 16)
  }
}

// The start and sound buttons are the only places that unlock browser audio.
export function enableSound(on: boolean) {
  if (on && !audio) audio = mixer(new AudioContext())
  if (!audio) return

  const { ctx, master } = audio
  master.gain.value = on ? volume : 0
  if (on && ctx.state === 'suspended') ctx.resume().catch(error => console.warn('Could not resume Hoop Ruckus sound', error))
}

// Starts and stops the band and the crowd along with the match.
export function playGroove(on: boolean) {
  clearInterval(timer)
  timer = undefined
  if (!audio) return

  const { ctx, music, crowd } = audio
  music.gain.setTargetAtTime(on ? 0.34 : 0, ctx.currentTime, on ? 0.2 : 0.06)
  crowd.gain.cancelScheduledValues(ctx.currentTime)
  crowd.gain.setTargetAtTime(on ? 0.035 : 0, ctx.currentTime, 0.2)
  if (!on) return

  schedule()
  timer = setInterval(schedule, 90)
}

function roar(level: number, seconds: number) {
  const { ctx, crowd, voices } = audio!
  const now = ctx.currentTime
  crowd.gain.cancelScheduledValues(now)
  crowd.gain.setTargetAtTime(level, now, 0.06)
  crowd.gain.setTargetAtTime(0.035, now + seconds, 0.5)
  voices.frequency.setTargetAtTime(620 + level * 1500, now, 0.08)
  voices.frequency.setTargetAtTime(620, now + seconds, 0.6)
}

export function play(cue: Cue) {
  if (!audio || !audio.master.gain.value) return
  const { ctx, master: out } = audio
  const now = ctx.currentTime
  const { power } = cue

  switch (cue.type) {
    case 'count': tone(out, 'square', 520, 520, now, 0.12, 0.13); break
    case 'tip':
      tone(out, 'square', 1040, 1040, now, 0.34, 0.14)
      hiss(out, 'bandpass', 500, 2600, now, 0.7, 0.5)
      break
    case 'bounce': {
      const level = Math.min(0.5, 0.1 + power * 0.045)
      tone(out, 'sine', 170, 70, now, 0.11, level)
      hiss(out, 'lowpass', 900, 300, now, 0.05, level * 0.5)
      break
    }
    case 'wall': tone(out, 'sine', 240, 110, now, 0.1, 0.24); hiss(out, 'bandpass', 1500, 900, now, 0.06, 0.2); break
    case 'board': tone(out, 'triangle', 190, 120, now, 0.18, 0.4); hiss(out, 'lowpass', 1300, 500, now, 0.07, 0.25); break
    case 'rim': for (const [f, l] of [[523, 0.16], [811, 0.12], [1330, 0.08]] as const) tone(out, 'sine', f, f * 0.995, now, 0.34, l); break
    case 'jump': hiss(out, 'bandpass', 900, 2100, now, 0.09, 0.13); break
    case 'sneeze': hiss(out, 'bandpass', 900, 1800, now, 0.12, 0.12); hiss(out, 'highpass', 2600, 1200, now + 0.16, 0.16, 0.4); break
    case 'bag': tone(out, 'sine', 120, 38, now, 0.22, 0.8); hiss(out, 'lowpass', 1200, 200, now, 0.22, 0.5); break
    case 'toll': [220, 331, 527, 743].forEach((f, i) => tone(out, 'sine', f, f * 0.995, now, 1.9 - i * 0.35, 0.3 / (i + 1))); break
    case 'encore': [523, 659, 784, 1047].forEach((f, i) => tone(out, 'triangle', f, f, now + i * 0.08, 0.2, 0.15)); roar(0.3, 1.2); break
    case 'scorch': hiss(out, 'highpass', 5000, 2500, now, 0.4, 0.35); break
    case 'hop': hiss(out, 'bandpass', 1300, 3000, now, 0.1, 0.17); break
    case 'stomp': tone(out, 'sine', 90, 30, now, 0.26, 0.9); hiss(out, 'lowpass', 900, 120, now, 0.18, 0.5); break
    case 'land': tone(out, 'sine', 110, 52, now, power > 1 ? 0.2 : 0.09, power > 1 ? 0.5 : 0.18); break
    case 'pass': case 'lob': hiss(out, 'bandpass', 700, 1900, now, 0.12, 0.28); break
    case 'catch': tone(out, 'sine', 230, 130, now, 0.06, 0.24); hiss(out, 'lowpass', 1500, 600, now, 0.04, 0.22); break
    case 'shoot': if (power) { tone(out, 'sine', 1568, 1568, now, 0.16, 0.12); tone(out, 'sine', 2093, 2093, now + 0.05, 0.22, 0.1) } break
    case 'swish': hiss(out, 'highpass', 5200, 2200, now, 0.26, 0.42); break
    case 'leap':
      hiss(out, 'bandpass', 380, power ? 3000 : 1500, now, power ? 0.8 : 0.26, power ? 0.5 : 0.26)
      if (power) tone(out, 'sawtooth', 110, 660, now, 0.8, 0.12)
      break
    case 'lunge': case 'spin': hiss(out, 'bandpass', 1200, 420, now, 0.15, 0.26); break
    case 'hit': tone(out, 'sine', 130, 42, now, 0.17, 0.75); hiss(out, 'lowpass', 2200, 260, now, 0.12, 0.5); break
    case 'strip': tone(out, 'triangle', 700, 330, now, 0.1, 0.17); break
    case 'slam': tone(out, 'sine', 96, 34, now, 0.34, 0.85); hiss(out, 'lowpass', 3000, 240, now, 0.3, 0.6); roar(0.12, 0.4); break
    case 'block': tone(out, 'square', 300, 90, now, 0.13, 0.2); hiss(out, 'lowpass', 2400, 400, now, 0.12, 0.5); roar(0.2, 0.7); break
    case 'ankles': [660, 550, 440].forEach((f, i) => tone(out, 'triangle', f, f * 0.94, now + i * 0.07, 0.11, 0.2)); roar(0.17, 0.6); break
    case 'steal': tone(out, 'triangle', 620, 930, now, 0.12, 0.18); break
    case 'step': { const f = [440, 554, 880][power - 1]!; tone(out, 'triangle', f, f, now, power === 3 ? 0.2 : 0.08, power === 3 ? 0.2 : 0.12); break }
    case 'skill': [587, 880, 1175].forEach((f, i) => tone(out, 'triangle', f, f, now + i * 0.045, 0.2, 0.17)); hiss(out, 'bandpass', 700, 3200, now, 0.3, 0.3); break
    case 'skim': tone(out, 'sine', 420, 900, now, 0.12, 0.3); hiss(out, 'highpass', 2600, 4800, now, 0.18, 0.3); break
    case 'dunk':
      tone(out, 'sine', 120, 38, now, 0.26, 0.85)
      for (const f of [410, 655, 1090]) tone(out, 'triangle', f, f * 0.97, now, 0.42, 0.13)
      break
    case 'cannonball':
      tone(out, 'sine', 90, 26, now, 0.7, 1)
      hiss(out, 'lowpass', 5200, 260, now, 1, 0.9)
      hiss(out, 'highpass', 2600, 5200, now + 0.08, 0.7, 0.3)
      break
    case 'score': [523, 659, 784].forEach((f, i) => tone(out, 'triangle', f, f, now + i * 0.055, 0.22, 0.14)); roar(0.3, 1); break
    case 'loose': for (const [f, l] of [[330, 0.2], [495, 0.16], [742, 0.1]] as const) tone(out, 'triangle', f, f * 0.96, now, 0.5, l); hiss(out, 'lowpass', 1800, 300, now, 0.14, 0.35); break
    case 'clank': for (const [f, l] of [[392, 0.12], [927, 0.08]] as const) tone(out, 'sine', f, f * 0.99, now, 0.24, l * power); break
    case 'grab': tone(out, 'sawtooth', 150, 210, now, 0.16, 0.08); break
    case 'lift': tone(out, 'triangle', 392, 523, now, 0.09, 0.15); break
    case 'toss': hiss(out, 'bandpass', 500, 1500, now, 0.2, 0.28); break
    case 'hung': [523, 784].forEach((f, i) => tone(out, 'triangle', f, f, now + i * 0.07, 0.24, 0.18)); break
    case 'stolen': [523, 659, 988].forEach((f, i) => tone(out, 'triangle', f, f, now + i * 0.07, 0.28, 0.2)); roar(0.2, 0.7); break
    case 'seesaw': tone(out, 'sine', 74, 40, now, 0.5, 0.8); [150, 210, 170].forEach((f, i) => tone(out, 'sawtooth', f, f * 1.25, now + 0.05 + i * 0.09, 0.16, 0.06)); hiss(out, 'lowpass', 700, 250, now + 0.1, 0.6, 0.4); break
    case 'stir': hiss(out, 'bandpass', 260, 620, now, 1.3, 0.22, 0.6); break
    case 'gust': hiss(out, 'bandpass', 420, 900, now, 3.6, 0.34, 0.5); hiss(out, 'bandpass', 700, 300, now + 1.6, 3, 0.26, 0.6); break
    case 'flap': hiss(out, 'lowpass', 1500, 300, now, 0.2, 0.5); hiss(out, 'bandpass', 500, 300, now + 0.12, 0.16, 0.3); break
    case 'bell': for (let i = 0; i < 5; i++) { tone(out, 'triangle', 1180, 1170, now + i * 0.26, 0.24, 0.15); tone(out, 'sine', 2360, 2340, now + i * 0.26, 0.14, 0.07) } break
    case 'turn': tone(out, 'sawtooth', 48, 62, now, 3.8, 0.12); hiss(out, 'lowpass', 340, 520, now, 3.8, 0.4, 0.5); break
    case 'hiss': hiss(out, 'highpass', 3600, 5200, now, 1, 0.1); break
    case 'steam': hiss(out, 'bandpass', 2600, 1200, now, 0.95, 0.6, 0.4); break
    case 'sprout': [330, 392, 494, 587].forEach((f, i) => tone(out, 'sine', f, f * 1.12, now + i * 0.1, 0.18, 0.06)); break
    case 'torn': hiss(out, 'bandpass', 2400, 700, now, 0.24, 0.4); tone(out, 'triangle', 420, 220, now, 0.12, 0.12); break
    case 'shush': hiss(out, 'highpass', 4200, 5200, now, 0.75, 0.55); tone(out, 'sine', 120, 60, now + 0.5, 0.2, 0.4); break
    case 'lights': tone(out, 'square', 90, 90, now, 0.05, 0.16); tone(out, 'triangle', 660, 880, now + 0.06, 0.24, 0.1); break
    case 'topple': for (let i = 0; i < 7; i++) tone(out, 'triangle', 210 - i * 14, 90, now + i * 0.055 + (i % 2) * 0.02, 0.1, 0.32); hiss(out, 'lowpass', 1100, 300, now + 0.1, 0.4, 0.4); break
    case 'rattle': for (let i = 0; i < 10; i++) { tone(out, 'triangle', 190 + i % 2 * 50, 110, now + i * 0.13, 0.06, 0.26); hiss(out, 'bandpass', 900, 700, now + i * 0.13, 0.04, 0.16) } break
    case 'trap': tone(out, 'sine', 130, 48, now, 0.22, 0.6); hiss(out, 'lowpass', 900, 200, now, 0.16, 0.5); break
    case 'vanish': hiss(out, 'bandpass', 2200, 400, now, 0.35, 0.4); tone(out, 'sine', 880, 180, now, 0.3, 0.16); break
    case 'limelight': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(out, 'triangle', f, f, now + i * 0.07, 0.26, 0.15)); roar(0.32, 1.5); break
    case 'tock': tone(out, 'triangle', 340, 190, now, 0.06, 0.1); break
    case 'chime': [0, 0.45, 0.9].forEach((at, i) => { tone(out, 'triangle', 700 + i * 90, 690 + i * 90, now + at, 0.3, 0.13); hiss(out, 'bandpass', 2600, 2200, now + at, 0.04, 0.12) }); break
    case 'strike': [98, 196, 233, 294, 392, 523].forEach((f, i) => tone(out, 'sine', f, f * 0.996, now, 2.6 - i * 0.3, 0.42 / (i * 0.6 + 1))); hiss(out, 'bandpass', 1800, 900, now, 0.08, 0.3); break
    case 'prick': [990, 1320].forEach((f, i) => tone(out, 'square', f, f * 0.7, now + i * 0.05, 0.07, 0.09)); break
    case 'tune': [659, 784, 659, 880, 988].forEach((f, i) => tone(out, 'square', f, f, now + i * 0.1, 0.09, 0.07)); break
    case 'teamup': [392, 494, 587].forEach((f, i) => tone(out, 'triangle', f, f, now + i * 0.07, 0.14, 0.16)); break
    case 'fling': tone(out, 'sine', 240, 980, now, 0.4, 0.24); hiss(out, 'bandpass', 600, 2400, now, 0.35, 0.34); roar(0.24, 0.9); break
    case 'incoming': tone(out, 'triangle', 420, 900, now, 0.28, 0.14); tone(out, 'triangle', 900, 500, now + 0.28, 0.5, 0.1); break
    case 'thud': tone(out, 'sine', 130, 60, now, 0.12, Math.min(0.4, power * 0.05)); break
    case 'take': tone(out, 'triangle', 392, 523, now, 0.09, 0.14); break
    case 'hurl': hiss(out, 'bandpass', 700, 1700, now, 0.2, 0.32); break
    case 'ringed': tone(out, 'square', 240, 120, now, 0.09, 0.12); tone(out, 'triangle', 330, 700, now + 0.08, 0.2, 0.2); roar(0.18, 0.7); break
    case 'wriggle': tone(out, 'sawtooth', 300 + Math.random() * 160, 460, now, 0.07, 0.06); break
    case 'freed': tone(out, 'triangle', 500, 1100, now, 0.14, 0.18); break
    case 'plugged': tone(out, 'triangle', 523, 262, now, 0.2, 0.2); hiss(out, 'bandpass', 800, 400, now, 0.12, 0.3); break
    case 'popped': tone(out, 'sine', 340, 900, now, 0.09, 0.22); break
    case 'boing': tone(out, 'sine', 170, 620, now, 0.3, 0.32); tone(out, 'triangle', 340, 1240, now, 0.2, 0.08); break
    case 'burst': hiss(out, 'highpass', 900, 5000, now, 0.3, 0.6); tone(out, 'square', 180, 60, now, 0.08, 0.3); break
    case 'mount': case 'boost': for (const at of [0, 0.13]) { tone(out, 'sine', 1760, 1740, now + at, 0.3, 0.12); tone(out, 'sine', 2637, 2620, now + at, 0.2, 0.06) } break
    case 'crash': tone(out, 'sine', 120, 45, now, 0.25, 0.7); hiss(out, 'bandpass', 2200, 700, now, 0.3, 0.5); break
    case 'wreck': for (let i = 0; i < 6; i++) tone(out, 'triangle', 300 + (i * 197) % 420, 110, now + i * 0.07, 0.16, 0.24); hiss(out, 'lowpass', 1800, 260, now, 0.7, 0.6); roar(0.32, 1.4); break
    case 'gurgle': for (let i = 0; i < 9; i++) tone(out, 'sine', 120 + i % 3 * 45, 260 + i % 4 * 60, now + i * 0.16, 0.12, 0.2); break
    case 'geyser': hiss(out, 'bandpass', 420, 2800, now, 1.2, 0.7, 0.5); tone(out, 'sine', 70, 40, now, 0.5, 0.6); break
    case 'launch': tone(out, 'sine', 260, 1040, now, 0.42, 0.18); break
    case 'flood': hiss(out, 'bandpass', 900, 500, now, 1.6, 0.22); break
    case 'slip': tone(out, 'sine', 980, 210, now, 0.34, 0.2); hiss(out, 'highpass', 2200, 3600, now + 0.1, 0.2, 0.25); break
    case 'overtime': [440, 440, 660].forEach((f, i) => tone(out, 'square', f, f, now + i * 0.14, 0.13, 0.12)); break
    case 'half': tone(out, 'sawtooth', 196, 194, now, 0.5, 0.2); roar(0.22, 1.4); break
    case 'buzzer': tone(out, 'sawtooth', 196, 194, now, 0.85, 0.24); tone(out, 'sawtooth', 247, 245, now, 0.85, 0.16); roar(0.34, 2.4); break
  }
}
