import { Math as PMath, type GameObjects, type Scene } from 'phaser'

import type { Sea } from '../rules.ts'
import { Pixels, texture } from './pixels.ts'
import { regionalFloor, regionalSky, waterColors } from './regions.ts'

type Random = (lo: number, hi: number) => number

function cloud(p: Pixels, r: Random, x: number, y: number, size: number) {
  const puffs = []

  for (let i = -4; i <= 4; i++) {
    const radius = Math.ceil(size * (5 - Math.abs(i)) * r(12, 22) / 100)
    puffs.push({ x: x + size * i * 0.72, radius })
  }

  for (const { x, radius } of puffs) {
    p.oval('#8cd6fb', x, y, radius + 4, Math.ceil(radius * 0.56))
    p.oval('#e0faff', x, y - radius * 0.4, radius + 1, radius)
  }

  for (const { x, radius } of puffs) {
    p.oval('#fffcec', x - 2, y - radius * 0.58, radius, Math.ceil(radius * 0.74))
    p.oval('#c2e8fc', x - 3, y + 1, radius, Math.ceil(radius * 0.49))
    p.oval('#a6d9f7', x, y + radius * 0.24, radius + 4, Math.ceil(radius * 0.26))
    p.box('#eafffe', x - radius, y - 2, radius * 2 + r(3, 12), 2)
  }

  p.box('#a6d9f7', x - size * 3, y + 4, size * 6, 3)
}

function lighthouse(p: Pixels, x: number, y: number) {
  const shadow = '#183c68'
  p.box(shadow, x - 6, y - 30, 13, 30)

  for (let i = 0; i < 28; i++) {
    const width = i < 13 ? 5 : 6
    const stripe = i % 14 < 7

    p.box(stripe ? '#d13937' : '#aac2d8', x - width, y - 28 + i, width * 2 + 1)
    p.box(stripe ? '#ff6943' : '#fffbd8', x - 1, y - 28 + i, width + 2)
    p.box(shadow, x - width - 1, y - 28 + i)
  }

  p.box(shadow, x - 8, y - 31, 17, 3)
  p.box(shadow, x - 5, y - 39, 11, 8)
  p.box('#ffb441', x - 3, y - 37, 7, 6)
  p.box('#fffed1', x, y - 37, 4, 5)
  p.box(shadow, x - 8, y - 39, 17, 2)

  p.box(shadow, x, y - 49, 1, 8)
  for (let i = 1; i <= 5; i++) p.box('#e94034', x - i, y - 44 + i, i * 2 + 1)
  for (let i = 0; i < 2; i++) p.box(shadow, x, y - 18 + i * 13, 2, 3)

  p.box('#fff1c1', x + 7, y - 8, 13, 8)
  p.box(shadow, x + 12, y - 4, 3, 4)
  for (let i = 0; i < 6; i++) p.box('#d93d36', x + 10 - i, y - 13 + i, 7 + i * 2)

  p.glow('#ffea84', x + 1, y - 34, 6)
}

function sky(p: Pixels, r: Random, w: number, horizon: number, menu: boolean) {
  const gradient = p.ctx.createLinearGradient(0, 0, 0, horizon)
  gradient.addColorStop(0, '#226bce')
  gradient.addColorStop(0.43, '#42bafa')
  gradient.addColorStop(0.83, '#99eafc')
  gradient.addColorStop(1, '#ffefb4')
  p.ctx.fillStyle = gradient
  p.ctx.fillRect(0, 0, w, horizon)

  const sx = Math.round(w * 0.765)
  const sy = horizon - (menu ? 57 : 27)
  const radius = menu ? 24 : 13

  p.glow('#ffefa5', sx, sy, radius * 3.2)
  p.oval('#ffe68b', sx, sy, radius)
  p.oval('#fffbc2', sx, sy - 1, radius - 1)
  p.oval('#ffffe9', sx, sy - 3, radius - 4)

  for (let i = 0; i < 56; i++) {
    const x = r(0, w)
    const y = r(horizon * 0.21, horizon - 3)
    p.box('#ffffff42', x, y, r(4, 38), r(1, 2))
  }

  const scale = menu ? Math.min(1, w / 580) : 0.6
  cloud(p, r, w * 0.015, horizon - 65 * scale, 44 * scale)
  cloud(p, r, w * 0.97, horizon - 76 * scale, 38 * scale)
  cloud(p, r, w * 0.2, horizon - 33 * scale, 20 * scale)
  cloud(p, r, w * 0.87, horizon - 28 * scale, 19 * scale)

  for (let i = 0; i < 3; i++) {
    p.box('#fff8cd', sx - r(10, 36), sy + radius * 0.52 + i * 4, r(20, 54), 1)
  }

  for (let layer = 0; layer < 3; layer++) {
    const colors = ['#81c7df', '#5198bf', '#326e9a']
    let jitter = 0

    for (let x = 0; x < w; x += 2) {
      const edge = Math.abs(x / w - 0.5) * 2
      jitter = jitter * 0.8 + r(-1, 1)

      const ridge = 21 + Math.sin(x * 0.065 + layer * 7) * 7 + Math.sin(x * 0.157) * 3 + jitter
      const height = Math.round((edge * ridge - layer * 4 + (layer === 0 ? 4 : 0)) * scale)
      if (height > 0) p.box(colors[layer]!, x, horizon - height, 2, height)
    }
  }

  for (const left of [true, false]) {
    const length = w * (left ? 0.262 : 0.19)

    for (let i = 0; i < length; i += 2) {
      const t = i / length
      const x = left ? i : w - i - 2
      const hill = (left ? 25 + 4 * Math.sin(t * 5) : 39 - t * 11 + Math.sin(t * 10) * 8)
      const shore = Math.max(1, hill * (1 - t ** 3) + r(-1, 1)) * scale
      const y = horizon - shore

      p.box('#173e68', x, y, 3, shore + 1)
      p.box(r(0, 3) ? '#216577' : '#274d75', x, y + 3, 3, r(3, 7))
      p.box('#168772', x, y - 1, 3, r(3, 7))
      p.box(r(0, 1) ? '#58bf6b' : '#95d370', x, y - 2, 4, 2)

      if (t < 0.85 && r(0, 4) === 0) {
        const h = r(4, 12)
        p.box('#195766', x, y - h, 2, h)
        p.box('#207875', x - 2, y + 1 - h * 0.65, 6, h * 0.6)
      }

      if (r(0, 3) === 0) p.box('#377498', x, horizon - 4, 4, 2)
    }
  }

  if (menu) lighthouse(p, Math.round(w * 0.143), horizon - Math.round(21 * scale))
}

function reef(p: Pixels, r: Random, w: number, h: number, surface: number, menu: boolean) {
  const depth = h - surface

  for (let layer = 0; layer < 3; layer++) {
    const color = ['#07457e', '#072f63', '#061c43'][layer]!
    let noise = 0

    for (let x = 0; x < w; x += 3) {
      noise = noise * 0.84 + r(-2, 2)

      const cliff = Math.abs(2 * x / w - 1) ** 3
      const shape = Math.cos(x * 0.043 + 7 * layer) * 9 + Math.sin(x * 0.1) * 4
      const rise = (41 + cliff * depth * 0.31 - 16 * layer + noise + shape) * (menu ? 1 : 0.56)
      if (rise > 0) p.box(color, x, h - rise, 4, rise)
    }
  }

  function kelp(x: number, y: number, size: number, color: string) {
    const phase = r(0, 6)

    for (let i = 0; i < size; i++) {
      const xx = x + Math.sin(phase + i * 0.18) * size * 0.08
      p.box(color, xx, y - i, 2)

      if (i % 5 === 0) {
        const side = i % 10 ? 1 : -1
        const leaf = r(4, 9)
        p.line(color, xx, y - i, xx + side * leaf, y - i - leaf, 2)
        p.line(color, xx, y - i, xx + side * leaf, y - i - leaf + 3)
      }
    }
  }

  function coral(x: number, y: number, side: number, size: number) {
    const f = (dx: number, dy: number, dx2: number, dy2: number) => {
      const color = dy2 < -17 ? '#ff8865' : '#d8466d'
      p.line(color, x + dx * side, y + dy, x + dx2 * side, y + dy2, size)
    }

    f(0, 0, 0, -23)
    f(0, -5, 9, -14)
    f(9, -14, 9, -22)
    f(9, -13, 15, -15)
    f(15, -15, 15, -19)
    f(0, -11, -6, -15)
    f(-6, -15, -6, -20)
    f(0, -18, 4, -22)
    f(4, -22, 4, -28)
  }

  for (let x = 0; x < w; x += r(3, 8)) {
    const edge = Math.abs(x * 2 / w - 1) ** 4
    const y = h - 1 - (6 + edge * 28 + 4 * Math.cos(x / 26)) * (menu ? 1 : 0.5)
    const height = r(3, 12) + edge * r(20, 61)
    kelp(x, y, height * (menu ? 1 : 0.46), r(0, 2) ? '#05264a' : '#084570')
  }

  if (menu) {
    for (const side of [1, -1]) {
      const edge = side === 1 ? 0 : w

      for (let i = 0; i < 16; i++) {
        const x = r(3, 75)
        kelp(edge + side * x, h - 12, (1 - x / 100) * r(34, 84), r(0, 1) ? '#087184' : '#036076')
      }

      coral(edge + side * 49, h - 23, side, 3)
      coral(edge + side * 87, h - 8, -side, 2)

      for (let i = 0; i < 7; i++) {
        const x = edge + side * r(18, 40)
        const y = h - r(25, 42)

        p.box('#724db0', x, y, 6, h - y)
        p.box('#e98aee', x, y - 1, 6, 3)
        p.box('#50368d', x + 2, y, 3)
      }
    }
  }

  for (let x = 0; x <= w + 10; x += r(8, 15)) {
    const edge = Math.abs(x * 2 / w - 1) ** 4
    const height = Math.round((edge * 25 + r(1, 8)) * (menu ? 1 : 0.68))
    p.oval('#095079', x, h, r(12, 21), height + 1)
    p.oval('#04132e', x, h + 1, r(14, 22), height + 1)
  }
}

function random(): Random {
  // A private, fixed seed keeps scenery repeatable without consuming gameplay randomness.
  const rng = new PMath.RandomDataGenerator(['tideline'])
  return (a, b) => rng.between(Math.ceil(a), Math.floor(b))
}

function shoreline(p: Pixels, r: Random, w: number, surface: number, menu: boolean, sea: Sea) {
  const horizon = surface - (menu ? 16 : 10)

  if (sea === 'bay') sky(p, r, w, horizon, menu || horizon > 165)
  else regionalSky(p, r, w, horizon, sea)

  const [highlight, mid, shadow] = sea === 'bay' ? ['#76eceb', '#1c8dc3', '#266caa'] as const : waterColors[sea]
  p.box(mid, 0, horizon, w, surface - horizon)
  p.box(highlight, 0, horizon + 2, w, 2)

  for (let i = 0; i < w * 0.85; i++) {
    const x = r(0, w)
    const bright = Math.abs(x - w * 0.765) < r(10, 43)
    p.box(bright ? '#fffac1' : r(0, 1) ? highlight : shadow, x, r(horizon, surface), r(1, 19))
  }
}

export function drawRoute(canvas: HTMLCanvasElement, sea: Sea) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not draw sea preview')
  shoreline(new Pixels(ctx), random(), canvas.width, canvas.height, false, sea)
}

function landscape(p: Pixels, w: number, h: number, surface: number, menu: boolean, sea: Sea) {
  const r = random()
  shoreline(p, r, w, surface, menu, sea)

  const water = p.ctx.createLinearGradient(0, surface, 0, h)
  const colors = waterColors[sea]

  water.addColorStop(0, colors[0])
  water.addColorStop(0.11, colors[1])
  water.addColorStop(0.34, colors[2])
  water.addColorStop(0.67, colors[3])
  water.addColorStop(1, colors[4])
  p.ctx.fillStyle = water
  p.ctx.fillRect(0, surface, w, h - surface)

  const light = p.ctx.createLinearGradient(0, surface, 0, h)
  light.addColorStop(0, '#a0ffff2d')
  light.addColorStop(0.85, '#a0ffff00')
  p.ctx.fillStyle = light

  for (let i = 0; i < w / 30; i++) {
    const x = r(0, w + 100)
    const width = r(5, 42)
    const lean = r(65, 131)

    p.ctx.beginPath()
    p.ctx.moveTo(x, surface)
    p.ctx.lineTo(x + width, surface)
    p.ctx.lineTo(x + width * 1.6 - lean, h)
    p.ctx.lineTo(x - lean, h)
    p.ctx.fill()
  }

  for (let i = 0; i < w; i++) {
    p.box('#c7ffff44', r(0, w), surface + 3 + Math.pow(r(1, 5), 2), r(2, 14))
  }

  for (let i = 0; i < w * 0.45; i++) {
    p.box('#cdffff4d', r(0, w), r(surface, h), r(1, 2))
  }

  reef(p, r, w, h, surface, menu || h > 650)
  regionalFloor(p, r, w, h, sea)
}

export class Ocean {
  private backdrop: GameObjects.Image

  g: GameObjects.Graphics
  width: number
  height: number
  surface: number

  private sea: Sea

  time = 0

  constructor(scene: Scene, surface: number, menu: boolean, sea: Sea = 'bay') {
    const { width, height } = scene.scale

    this.width = width
    this.height = height

    this.surface = surface
    this.sea = sea

    // Bake the landscape once per size. Waves and trails share the graphics layer above it.
    if (scene.textures.exists('ocean')) scene.textures.remove('ocean')
    texture(scene, 'ocean', width, height, p => landscape(p, width, height, surface, menu, sea))
    this.backdrop = scene.add.image(0, 0, 'ocean').setOrigin(0).setDepth(-2)
    this.g = scene.add.graphics().setDepth(-1)
  }

  destroy() {
    this.backdrop.destroy()
    this.g.destroy()
  }

  draw(ms: number) {
    const t = this.time = ms / 1000
    const { g, width: w, height: h, surface, sea } = this

    g.clear()

    if (sea === 'storm' || sea === 'ice' || sea === 'lava') {
      const rain = sea === 'storm'
      const ash = sea === 'lava'

      g.fillStyle(ash ? 0xffb42b : 0xf1ffff, rain ? 0.4 : 0.85)

      for (let i = 0; i < (rain ? 110 : 65); i++) {
        const x = Math.round((i * 137 + t * (rain ? 72 : 11)) % w)
        const y = (i * 97 + t * (rain ? 220 : 12 + i % 25)) % surface
        g.fillRect(x, Math.round(ash ? surface - y : y), rain ? 1 : 2, rain ? 7 : 2)
      }
    }

    for (let i = 0; i < 65; i++) {
      const x = Math.round((i * 137 + t * 15) % w)
      const y = surface - 1 - i % 9
      g.fillStyle(0xfffbdc, 0.55 + 0.4 * Math.sin(i + t * 2)).fillRect(x, y, i % 10 + 1, 1)
    }

    for (let x = 0; x < w; x += 4) {
      const swell = sea === 'storm' ? Math.sin(x * 0.04 - t * 4) * 3 : 0
      const y = surface + Math.round(swell + 1.3 * Math.sin(x * 0.1 + t * 3) + Math.sin(x * 0.27 - t * 2))

      g.fillStyle(0x0367a8).fillRect(x, y, 4, 4)
      g.fillStyle(sea === 'lava' || sea === 'port' ? 0xffc78a : 0xaeffff).fillRect(x, y - 1, 4, 2)
      if (y <= surface) g.fillStyle(0xffffff).fillRect(x, y - 2, 4, 2)
    }

    for (let i = 0; i < 50; i++) {
      const x = i * 213 % w + Math.sin(i + t) * 4
      const y = h - ((i * 173 + t * (4 + i % 8)) % (h - surface - 7))
      this.bubble(x, y, i % 9 === 0 ? 2 : 1, 0.35)
    }

    for (let i = 0; i < 6; i++) {
      const x = Math.round(w * 0.255 + Math.sin(t * 0.23) * 24 + i * 8)
      const y = Math.round(surface * 0.53 + Math.cos(i * 2.8) * 6 + i * 3 + Math.sin(t) * 2)
      const flap = Math.round(Math.sin(t * 4 + i) * 2)

      g.fillStyle(0x194c79)
      g.fillRect(x, y, 3, 1).fillRect(x - 2, y + flap, 2, 1).fillRect(x + 3, y + flap, 2, 1)
    }

    for (let i = 0; i < 15; i++) {
      const dir = i < 8 ? 1 : -1
      const x = Math.floor(w * (dir === 1 ? 0.08 : 0.88) + i * 11 % 73 + Math.cos(t * 0.5 + i) * 5 + dir * Math.sin(t * 0.17) * 32)
      const y = Math.floor(surface + (h - surface) * (dir === 1 ? 0.56 : 0.29) + Math.sin(i * 72 + t * 0.4) * 10)

      g.fillStyle(0x02366e, 0.58).fillRect(x, y, 8, 2).fillRect(x + 2, y - 1, 4, 4)
      g.fillRect(x + (dir === 1 ? -2 : 8), y - 1, 2, 4)
    }
  }

  bubble(x: number, y: number, radius: number, alpha: number) {
    const g = this.g
    x = Math.round(x)
    y = Math.round(y)

    if (radius <= 1) {
      g.fillStyle(0xdfffff, alpha).fillRect(x, y, 2, 2)
    } else {
      g.lineStyle(1, 0x98f7ff, alpha).strokeCircle(x, y, radius)
      g.fillStyle(0xffffff, alpha).fillRect(x - radius + 1, y - 2, 2, 1)
    }
  }

  trail(x: number, y: number, dx: number, dy: number) {
    for (let i = 0; i < 12; i++) {
      const age = (this.time * 0.75 + i * 0.137) % 1
      this.bubble(x + dx * age + Math.sin(i * 7 + age * 4) * 4,
        y + dy * age + Math.sin(i * 4 - age * 5) * 4, i % 5 === 0 ? 3 : 1, 0.92 - age * 0.85)
    }
  }

  wake(x: number, scale: number, sign: number) {
    const { g, surface, time } = this

    for (let i = 0; i < 24; i++) {
      const age = (time * 1.4 + i * 0.079) % 1
      const px = Math.round(x - sign * scale * (54 + age * 47))
      const py = surface - Math.round(Math.sin(age * Math.PI) * (i % 9) * scale)
      g.fillStyle(i % 2 ? 0xeaffff : 0x7feff5, 1 - age).fillRect(px, py, 6, 2)
    }

    for (let i = 0; i < 7; i++) {
      const age = (time * 0.55 + i / 7) % 1
      const size = Math.round((3 + age * 6) * scale)

      g.fillStyle(0xdde7ee, 0.72 * (1 - age))
      g.fillRect(Math.round(x - sign * scale * (22 + 37 * age)),
        Math.round(surface - (36 + age * 12) * scale), size, size)
    }
  }
}
