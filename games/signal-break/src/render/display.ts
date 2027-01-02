import { CanvasTexture, SRGBColorSpace } from 'three'
import { deviceTime, keysDown, plantTime, type Device } from '../simulation/device.ts'

const [width, height] = [192, 128]
const calm = '#63f0cb', eager = '#ffb24a', alarm = '#ff5236'
const code = [4, 0, 9, 2, 7, 1]

// Which of the seven bars of a digit light up: top, both upper sides, middle,
// both lower sides, bottom.
const digits = [0b1110111, 0b0010010, 0b1011101, 0b1011011, 0b0111010, 0b1101011, 0b1101111, 0b1010010, 0b1111111, 0b1111011]

function digit(c: CanvasRenderingContext2D, value: number, x: number, y: number, w: number, h: number) {
  const t = w * .2, half = h / 2
  const bars = [[x + t, y, w - 2 * t, t], [x, y + t, t, half - 1.5 * t], [x + w - t, y + t, t, half - 1.5 * t],
    [x + t, y + half - t / 2, w - 2 * t, t], [x, y + half + t / 2, t, half - 1.5 * t], [x + w - t, y + half + t / 2, t, half - 1.5 * t],
    [x + t, y + h - t, w - 2 * t, t]] as const
  const ink = c.globalAlpha
  for (const [i, bar] of bars.entries()) {
    c.globalAlpha = ink * (digits[value]! >> 6 - i & 1 ? 1 : .09)
    c.fillRect(...bar)
  }
  c.globalAlpha = ink
}

// The small screen needs no words: a spectrum at rest, the code while it is
// typed, and then the seconds that are left.
export class Display {
  readonly texture: CanvasTexture
  private readonly context: CanvasRenderingContext2D
  private shown = ''

  constructor() {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    this.context = canvas.getContext('2d')!
    this.texture = new CanvasTexture(canvas)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.anisotropy = 4
    // The model counts from the top, like every glTF file.
    this.texture.flipY = false
  }

  private spectrum(time: number, power: number, top: number) {
    const c = this.context, count = 26, room = height - 12 - top
    for (let i = 0; i < count; i++) {
      // Carriers stand still while the noise between them moves.
      const carrier = Math.exp(-(((i * 7) % 26 - 6) ** 2) / 9)
      const noise = .5 + .5 * Math.sin(time * (5 + i % 7) + i * 2.4) * Math.cos(time * 3.1 + i * 1.7)
      const level = Math.min(1, .1 + .42 * carrier + .18 * noise + power * (.5 + .5 * noise))
      const steps = Math.round(level * room / 6)
      for (let k = 0; k < steps; k++) {
        c.globalAlpha = .45 + .55 * k / steps
        c.fillRect(10 + i * 6.65, height - 12 - 6 * (k + 1), 5, 4)
      }
    }
    c.globalAlpha = 1
  }

  show(device: Device, time: number, reduced: boolean) {
    const { state, operator, elapsed } = device
    const planting = state.kind === 'carried' && operator ? elapsed / plantTime : 0
    const key = `${state.kind}${Math.floor(time * (reduced ? 1 : 12))}${operator ? Math.floor(elapsed * 12) : ''}`
    if (key === this.shown) return
    this.shown = key
    this.texture.needsUpdate = true

    const c = this.context, armed = state.kind === 'armed'
    c.globalAlpha = 1
    c.fillStyle = armed ? '#1a0603' : '#03110f'
    c.fillRect(0, 0, width, height)
    c.fillStyle = armed ? alarm : planting ? eager : calm
    c.globalAlpha = .12
    for (let x = 10; x < width; x += 34.4) c.fillRect(x, 10, 1, height - 20)
    for (let y = 10; y < height; y += 27) c.fillRect(10, y, width - 20, 1)
    c.globalAlpha = 1

    const moving = reduced ? 0 : time
    if (state.kind === 'defused') {
      c.fillRect(10, height - 20, width - 20, 2)
      c.lineWidth = 9
      c.strokeStyle = calm
      c.stroke(new Path2D('M66 58 88 80 130 32'))
    } else if (state.kind === 'armed') {
      this.spectrum(moving, .8, 84)
      const left = Math.max(0, Math.min(deviceTime, Math.ceil(state.deadline - time)))
      const values = [Math.floor(left / 10), left % 10]
      for (const [i, value] of values.entries()) digit(c, value, 48 + i * 52, 14, 42, 64)
      if (!operator) return
      c.fillStyle = calm
      c.fillRect(10, height - 9, (width - 20) * elapsed / device.duration, 4)
    } else if (planting) {
      this.spectrum(moving, .7 * planting, 66)
      const typed = keysDown(elapsed)
      for (const [i, value] of code.entries()) {
        const x = 15 + i * 28
        if (i < typed) digit(c, value, x, 18, 20, 32)
        else c.fillRect(x + 2, 47, 16, 3)
      }
    } else {
      this.spectrum(moving, 0, 34)
      // Four masts, and the charge of the battery.
      for (let i = 0; i < 4; i++) c.fillRect(13 + i * 8, 24 - 3 * (i + 1), 4, 3 * (i + 1))
      c.strokeStyle = calm
      c.lineWidth = 2
      c.strokeRect(154, 13, 22, 10)
      c.fillRect(177, 16, 3, 4)
      c.fillRect(157, 16, 12, 4)
    }
  }
}
