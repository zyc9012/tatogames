import type { Stone } from './gameplay/board.ts'

let context: AudioContext | undefined

export function unlock(onError: () => void) {
  if (typeof AudioContext === 'undefined') {
    onError()
    return
  }
  if (!context) {
    try {
      context = new AudioContext()
    } catch (error) {
      if (!(error instanceof DOMException || error instanceof TypeError)) throw error
      console.warn('Could not start Gomoku sound', error)
      onError()
      return
    }
  }

  if (context.state === 'suspended') {
    context.resume().catch(error => {
      console.warn('Could not resume Gomoku sound', error)
      onError()
    })
  }
}

function tone(ctx: AudioContext, frequency: number, time: number, length: number, gain: number) {
  const oscillator = ctx.createOscillator()
  const volume = ctx.createGain()
  oscillator.frequency.value = frequency
  volume.gain.setValueAtTime(0, time)
  volume.gain.linearRampToValueAtTime(gain, time + 0.002)
  volume.gain.exponentialRampToValueAtTime(0.0001, time + length)
  oscillator.connect(volume).connect(ctx.destination)
  oscillator.start(time)
  oscillator.stop(time + length)
}

export function play(stone: Stone, won: boolean) {
  const ctx = context
  if (!ctx) return

  const now = ctx.currentTime
  const pitch = stone === 1 ? 430 : 510
  tone(ctx, pitch, now, 0.115, 0.23)
  tone(ctx, pitch * 2.77, now, 0.048, 0.12)
  tone(ctx, pitch * 4.19, now, 0.023, 0.06)
  if (won) {
    [523, 659, 784, 1046].forEach((note, i) => tone(ctx, note, now + 0.14 + i * 0.09, 0.45, 0.09))
  }
}
