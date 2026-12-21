import type { Hit } from './physics.ts'
import { clamp, halfWidth } from './table.ts'

let audio: AudioContext | undefined
let volume: GainNode
let noise: AudioBuffer
let lastContact = 0

export function enableSound(enabled: boolean) {
  if (enabled && !audio) {
    audio = new AudioContext()
    volume = audio.createGain()
    volume.connect(audio.destination)

    noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.12), audio.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }

  if (!audio) return
  volume.gain.value = enabled ? 0.4 : 0
  if (enabled && audio.state === 'suspended') {
    audio.resume().catch(error => console.warn('Could not resume Cue Club sound', error))
  }
}

export function sound(type: Hit['type'] | 'cue', speed: number, x: number) {
  const ctx = audio
  if (!ctx || !volume.gain.value) return

  const now = ctx.currentTime
  if (type === 'ball') {
    if (speed < 0.06 || now - lastContact < 0.009) return
    lastContact = now
  }

  const pan = ctx.createStereoPanner()
  pan.pan.value = clamp(x / halfWidth, 1) * 0.58
  pan.connect(volume)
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
  filter.frequency.value = { ball: 3900, rail: 430, cue: 1300, pocket: 640 }[type]
  envelope.gain.setValueAtTime(strength * 0.68, now)
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + (type === 'pocket' ? 0.11 : 0.04))
  source.connect(filter).connect(envelope).connect(pan)
  source.start(now)

  if (type === 'ball') {
    knock(2460, 0.67, 0.041)
    knock(925, 0.56, 0.062)
  } else if (type === 'cue') {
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
