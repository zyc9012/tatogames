import { maxSpeed, type Hit } from './physics.ts'
import { clamp, halfWidth } from './table.ts'

let audio: AudioContext | undefined
let volume: GainNode
let noise: AudioBuffer
let impact: AudioBuffer | undefined
let nextContact = 0

async function loadImpact(ctx: AudioContext) {
  // Keep the small clip out of the JS bundle so muted games never download it.
  const response = await fetch(new URL('../assets/ball-impact.flac?no-inline', import.meta.url))
  if (!response.ok) throw new Error(`Ball impact audio: HTTP ${response.status}`)
  impact = await ctx.decodeAudioData(await response.arrayBuffer())
}

export function enableSound(enabled: boolean) {
  if (enabled && !audio) {
    audio = new AudioContext()
    volume = audio.createGain()
    volume.connect(audio.destination)

    noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.12), audio.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    loadImpact(audio).catch(error => console.warn('Could not load Cue Club ball impact; using short clicks.', error))
  }

  if (!audio) return
  volume.gain.value = enabled ? 0.4 : 0
  if (enabled && audio.state === 'suspended') {
    audio.resume().catch(error => console.warn('Could not resume Cue Club sound', error))
  }
}

function playImpact(ctx: AudioContext, pan: StereoPannerNode, speed: number, clusterSize: number) {
  const now = ctx.currentTime
  const sample = impact
  const force = Math.min(1, Math.sqrt(speed / maxSpeed))
  const filter = ctx.createBiquadFilter()
  filter.connect(pan)

  // The normal closing speed controls the attack. A thin cut should sound
  // lighter than a full hit even when the cue ball travels just as fast.
  if (sample) {
    filter.type = 'highshelf'
    filter.frequency.value = 3400
    filter.gain.value = -5 + 12 * force
  } else {
    // Supply a brief click while the local recording is being decoded.
    filter.type = 'bandpass'
    filter.frequency.value = 2400 + 1000 * force
  }

  const tap = (delay: number, level: number) => {
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    const start = now + delay
    source.buffer = sample ?? noise
    source.playbackRate.value = 0.94 + force * 0.1 + Math.random() * 0.03
    gain.gain.setValueAtTime(level * (0.09 + force), start)
    if (!sample) gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.012)
    source.connect(gain).connect(filter)
    source.start(start)
  }

  // The solver reports one contact for a packed rack. Give the compression
  // wave a short spread without creating extra hits for the referee.
  tap(0, 1)
  if (clusterSize > 2) tap(0.0024, 0.48)
  if (clusterSize >= 6) {
    tap(0.0061, 0.35)
    tap(0.0128, 0.24)
  }
}

export function sound(type: Hit['type'] | 'cue', speed: number, x: number, clusterSize = 2) {
  const ctx = audio
  if (!ctx || !volume.gain.value) return

  const now = ctx.currentTime
  if (type === 'ball') {
    if (speed < 0.06 || now < nextContact) return
    nextContact = now + 0.009
  }

  const pan = ctx.createStereoPanner()
  pan.pan.value = clamp(x / halfWidth, 1) * 0.58
  pan.connect(volume)
  if (type === 'ball') return playImpact(ctx, pan, speed, clusterSize)

  const strength = Math.min(1, 0.12 + Math.sqrt(speed / 7))
  const pitch = 0.95 + Math.random() * 0.1

  const knock = (hz: number, level: number, seconds: number, delay = 0) => {
    const tone = ctx.createOscillator()
    const envelope = ctx.createGain()
    const start = now + delay

    tone.frequency.setValueAtTime(hz * pitch, start)
    tone.frequency.exponentialRampToValueAtTime(hz * 0.68, start + seconds)
    envelope.gain.setValueAtTime(level * strength, start)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    tone.connect(envelope).connect(pan)
    tone.start(start)
    tone.stop(start + seconds)
  }

  const source = ctx.createBufferSource()
  const envelope = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  source.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.value = { rail: 430, cue: 1300, pocket: 640 }[type]
  envelope.gain.setValueAtTime(strength * 0.68, now)
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + (type === 'pocket' ? 0.11 : 0.04))
  source.connect(filter).connect(envelope).connect(pan)
  source.start(now)

  if (type === 'cue') {
    knock(620, 0.59, 0.054)
    knock(208, 0.78, 0.11)
  } else if (type === 'rail') {
    knock(129, 0.69, 0.15)
  } else {
    knock(268, 0.72, 0.17)
    knock(126, 0.72, 0.27, 0.091)
    knock(234, 0.36, 0.16, 0.17)
  }
}
