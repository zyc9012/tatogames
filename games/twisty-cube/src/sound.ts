let context: AudioContext | undefined

export function play(solved = false) {
  const ctx = context ??= new AudioContext()

  if (ctx.state === 'suspended') {
    ctx.resume().catch(error => console.warn('Could not resume cube audio', error))
  }

  const notes = solved ? [523, 659, 784, 1047] : [820, 490]

  notes.forEach((frequency, i) => {
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    const start = ctx.currentTime + i * (solved ? 0.08 : 0.025)
    const end = start + (solved ? 0.34 : 0.045)

    oscillator.type = 'triangle'
    oscillator.frequency.setValueAtTime(frequency, start)
    if (!solved) oscillator.frequency.exponentialRampToValueAtTime(140, end)

    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.1, start + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)

    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start(start)
    oscillator.stop(end)
  })
}
