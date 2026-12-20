import type { Scene } from 'phaser'

export function texture(scene: Scene, name: string, width: number, height: number, paint: (p: Pixels) => void) {
  const canvas = scene.textures.createCanvas(name, width, height)
  if (!canvas) throw new Error(`Could not create texture: ${name}`)
  paint(new Pixels(canvas.getContext()))
  canvas.refresh()
}

// Integer scanlines keep the edges crisp when Phaser scales a sprite.
export class Pixels {
  ctx: CanvasRenderingContext2D

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }

  box(color: string, x: number, y: number, w = 1, h = 1) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }

  oval(color: string, x: number, y: number, rx: number, ry = rx) {
    for (let row = -ry; row <= ry; row++) {
      const span = Math.round(rx * Math.sqrt(1 - (row / (ry + 0.25)) ** 2))
      this.box(color, x - span, y + row, 2 * span + 1)
    }
  }

  line(color: string, x: number, y: number, x2: number, y2: number, size = 1) {
    const n = Math.max(1, Math.abs(x2 - x), Math.abs(y2 - y))

    for (let i = 0; i <= n; i++) {
      this.box(color, x + (x2 - x) * i / n, y + (y2 - y) * i / n, size, size)
    }
  }

  glow(color: string, x: number, y: number, radius: number) {
    const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, color + '00')
    this.ctx.fillStyle = gradient
    this.ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
}
