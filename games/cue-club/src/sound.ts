import { maxSpeed, type Hit } from './simulation/physics.ts'
import { clamp } from './simulation/table.ts'

let audio: AudioContext | undefined
let volume: GainNode
let noise: AudioBuffer
let nextContact = 0

type Sound = Hit['type'] | 'cue'
const samples: Partial<Record<Sound, AudioBuffer>> = {}

// Even the smallest recording stays out of the initial and muted downloads.
const recordings = [
  ['ball', new URL('../assets/ball-impact.flac?no-inline', import.meta.url)],
  ['cue', new URL('../assets/cue-strike.flac?no-inline', import.meta.url)],
  ['rail', new URL('../assets/rail-bounce.flac?no-inline', import.meta.url)],
  ['pocket', new URL('../assets/pocket-drop.flac?no-inline', import.meta.url)],
] as const

async function load(ctx: AudioContext, type: Sound, url: URL) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${type} audio: HTTP ${response.status}`)
  samples[type] = await ctx.decodeAudioData(await response.arrayBuffer())
}

export function enableSound(enabled: boolean) {
  if (enabled && !audio) {
    audio = new AudioContext()
    volume = audio.createGain()
    volume.connect(audio.destination)

    noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.12), audio.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    for (const [type, url] of recordings) {
      load(audio, type, url).catch(error => console.warn(`Could not load Cue Club ${type}; using filtered noise.`, error))
    }
  }

  if (!audio) return
  volume.gain.value = enabled ? 0.4 : 0
  if (enabled && audio.state === 'suspended') {
    audio.resume().catch(error => console.warn('Could not resume Cue Club sound', error))
  }
}

export function sound(type: Sound, speed: number, position: number, clusterSize = 2) {
  const ctx = audio
  if (!ctx || !volume.gain.value) return

  const now = ctx.currentTime
  if (type === 'ball') {
    if (speed < 0.06 || now < nextContact) return
    nextContact = now + 0.009
  } else if (type === 'rail' && speed < 0.045) return

  const sample = samples[type]
  const force = Math.min(1, Math.sqrt(Math.max(0, speed) / maxSpeed))
  const pan = ctx.createStereoPanner()
  pan.pan.value = clamp(position, 1) * 0.58
  pan.connect(volume)
  const filter = ctx.createBiquadFilter()
  filter.connect(pan)

  // Hard strokes open up the recorded tone rather than adding a bright
  // click to leather, rubber or the pocket. Only resin gets a slight boost.
  if (sample) {
    filter.type = 'highshelf'
    filter.frequency.value = { ball: 3400, cue: 1500, rail: 440, pocket: 900 }[type]
    filter.gain.value = -5 + (type === 'ball' ? 7 : 5) * force
  } else {
    filter.type = 'bandpass'
    filter.frequency.value = { ball: 2100, cue: 570, rail: 210, pocket: 270 }[type] * (1 + 0.2 * force)
  }

  const tap = (delay: number, level: number) => {
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    const start = now + delay
    source.buffer = sample ?? noise
    source.playbackRate.value = 0.94 + force * 0.1 + Math.random() * 0.03
    if (sample) gain.gain.setValueAtTime(level, start)
    else {
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(level, start + (type === 'ball' ? 0.0005 : 0.004))
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (type === 'ball' ? 0.012 : 0.06))
    }
    source.connect(gain).connect(filter)
    source.start(start)
  }

  // Even a slow hanger drops under gravity. The rack, by contrast,
  // needs a short compression wave without extra referee events.
  if (type === 'pocket') return tap(0, 0.68 + 0.45 * force)
  const level = 0.09 + force
  tap(0, level)
  if (type === 'ball' && clusterSize > 2) {
    tap(0.0024, 0.48 * level)
    if (clusterSize >= 6) {
      tap(0.0061, 0.35 * level)
      tap(0.0128, 0.24 * level)
    }
  }
}
