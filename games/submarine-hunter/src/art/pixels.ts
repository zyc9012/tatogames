import type { GameObjects, Scene, Textures } from 'phaser'

export function fitCanvas(scene: Scene, width: number, height: number) {
  // Keep the world in game units, but rasterize at screen resolution. On large
  // displays leave only an integer enlargement to the browser.
  const density = Math.min(innerWidth / width, innerHeight / height) * devicePixelRatio
  const zoom = density / Math.max(1, Math.ceil(Math.max(width, height) * density / 1920))
  scene.scale.resize(Math.round(width * zoom), Math.round(height * zoom))
  scene.cameras.main.setOrigin(0).setZoom(zoom).setRoundPixels(false)
}

// Phaser's roundPixels snaps world coordinates before zoom. Snap the displayed
// top-left instead and restore the unrounded positions before the next physics step.
export function alignSprite(image: GameObjects.Image) {
  const camera = image.scene.cameras.main
  let x: number
  let y: number

  const snap = () => {
    x = image.x
    y = image.y

    const { zoom, matrixCombined } = camera
    const left = x * zoom + matrixCombined.e - image.displayOriginX
    const top = y * zoom + matrixCombined.f - image.displayOriginY

    image.setPosition(x + (Math.round(left) - left) / zoom, y + (Math.round(top) - top) / zoom)
  }

  const restore = () => image.setPosition(x, y)

  camera.on('prerender', snap)
  camera.on('postrender', restore)

  image.once('destroy', () => {
    camera.off('prerender', snap)
    camera.off('postrender', restore)
  })
}

function isCanvasTexture(texture: Textures.Texture): texture is Textures.CanvasTexture {
  return 'getContext' in texture && 'setSize' in texture
}

export function texture(scene: Scene, name: string, width: number, height: number, paint: (p: Pixels) => void) {
  const current = scene.textures.exists(name) && scene.textures.get(name)

  const canvas = current && isCanvasTexture(current)
    ? current.setSize(width, height)
    : scene.textures.createCanvas(name, width, height)

  if (!canvas) throw new Error(`Could not create texture: ${name}`)

  canvas.getContext().clearRect(0, 0, width, height)
  paint(new Pixels(canvas.getContext()))
  canvas.refresh()
}

// Round the pitch once, not the window positions individually.
export function rowCenters(center: number, count: number, pitch: number, scale: number) {
  const step = Math.round(pitch * scale)
  const start = Math.round(center * scale - (count - 1) * step / 2)
  return Array.from({ length: count }, (_, i) => start + i * step)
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
