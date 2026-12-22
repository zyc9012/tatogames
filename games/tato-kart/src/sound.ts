import type { Race } from './simulation/race.ts'

type Cue = 'ready' | 'go' | 'hit' | 'boost' | 'jet' | 'full' | 'lap' | 'finish'

const notes: Record<Cue, number[]> = {
  ready: [440], go: [880], hit: [92], boost: [240, 470, 660], jet: [330, 495],
  full: [880, 1320], lap: [587, 784, 988], finish: [523, 659, 784, 1047, 1319],
}

function motor(ctx: AudioContext) {
  const engine = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const volume = ctx.createGain()
  const tyres = ctx.createGain()
  const master = ctx.createGain()

  master.gain.value = 0.32
  master.connect(ctx.destination)
  engine.type = 'sawtooth'
  filter.frequency.value = 460
  volume.gain.value = 0
  engine.connect(filter).connect(volume).connect(master)
  engine.start()

  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const noise = buffer.getChannelData(0)
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1

  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true

  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1580
  tyres.gain.value = 0
  source.connect(band).connect(tyres).connect(master)
  source.start()

  return { ctx, master, engine, volume, tyres }
}

let audio: ReturnType<typeof motor> | undefined

// The start and sound buttons are the only places that unlock browser audio.
export function enableSound(on: boolean) {
  if (on && !audio) audio = motor(new AudioContext())
  if (!audio) return

  const { ctx, master } = audio
  master.gain.value = on ? 0.32 : 0

  if (on && ctx.state === 'suspended') {
    ctx.resume().catch(error => console.warn('Could not resume kart sound', error))
  }
}

export function driveSound(race?: Race) {
  if (!audio) return
  const { ctx, engine, volume, tyres } = audio
  const speed = race?.speed ?? 0
  const gear = Math.min(3, Math.floor(speed / 12))

  engine.frequency.setTargetAtTime(54 + speed * 4.3 - gear * 24, ctx.currentTime, 0.08)
  volume.gain.setTargetAtTime(race ? 0.08 + speed * 0.002 : 0, ctx.currentTime, 0.04)
  tyres.gain.setTargetAtTime(race ? Math.abs(race.slide) * 0.39 + (race.boost ? 0.25 : 0) : 0,
    ctx.currentTime, 0.05)
}

export function play(cue: Cue) {
  if (!audio || !audio.master.gain.value) return
  const { ctx, master } = audio

  notes[cue].forEach((pitch, i) => {
    const voice = ctx.createOscillator()
    const gain = ctx.createGain()
    const accelerating = cue === 'boost' || cue === 'jet'
    const start = ctx.currentTime + i * (accelerating ? 0.05 : 0.105)
    const end = start + (cue === 'ready' || cue === 'jet' ? 0.19 : 0.4)

    voice.type = cue === 'hit' ? 'sawtooth' : 'triangle'
    voice.frequency.setValueAtTime(pitch, start)
    if (cue === 'hit') voice.frequency.exponentialRampToValueAtTime(28, end)
    if (accelerating) voice.frequency.exponentialRampToValueAtTime(pitch * 2, end)

    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.46, start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.001, end)
    voice.connect(gain).connect(master)
    voice.start(start)
    voice.stop(end)
  })
}
