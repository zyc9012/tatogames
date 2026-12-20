type Cue = 'click' | 'start' | 'drop' | 'ping' | 'alarm' | 'boom' | 'clear' | 'fail'

let context: AudioContext | undefined
let volume: GainNode

export function enableSound(on: boolean) {
  if (on && !context) {
    context = new AudioContext()
    volume = context.createGain()
    volume.connect(context.destination)
  }

  if (!context) return

  volume.gain.value = on ? 0.28 : 0

  if (on && context.state === 'suspended') {
    context.resume().catch(error => console.warn('Could not resume sound', error))
  }
}

export function play(cue: Cue) {
  const ctx = context
  if (!ctx || volume.gain.value === 0) return

  const tone = (from: number, to: number, seconds: number, offset = 0, wave: OscillatorType = 'sine') => {
    const oscillator = ctx.createOscillator()
    const envelope = ctx.createGain()
    const start = ctx.currentTime + offset

    oscillator.type = wave
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds)

    envelope.gain.setValueAtTime(0.01, start)
    envelope.gain.exponentialRampToValueAtTime(0.55, start + 0.009)
    envelope.gain.exponentialRampToValueAtTime(0.001, start + seconds)

    oscillator.connect(envelope).connect(volume)
    oscillator.start(start)
    oscillator.stop(start + seconds)
  }

  switch (cue) {
    case 'click': tone(640, 940, 0.11, 0, 'triangle'); break
    case 'drop': tone(520, 78, 0.32, 0, 'triangle'); break
    case 'ping': tone(880, 780, 0.38); break

    case 'alarm':
      tone(970, 1250, 0.17)
      tone(970, 1250, 0.17, 0.16)
      break

    case 'boom':
      tone(135, 27, 0.72, 0, 'triangle')
      tone(78, 31, 0.48, 0.02, 'sawtooth')
      tone(260, 56, 0.2)
      break

    case 'start':
    case 'clear':
    case 'fail': {
      const notes = cue === 'clear' ? [392, 523, 659, 784, 1046] :
        cue === 'start' ? [330, 494, 659] : [330, 262, 196, 131]
      notes.forEach((note, i) => tone(note, note, 0.42, i * 0.11, 'triangle'))
    }
  }
}
