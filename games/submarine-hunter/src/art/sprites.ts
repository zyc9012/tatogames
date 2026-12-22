import type { Scene } from 'phaser'

import { boats, type Kind, type Sea, type Shot } from '../gameplay/rules.ts'
import { Pixels, rowCenters, texture } from './pixels.ts'

const ink = '#071b39'
const steel = '#3f6486'
const ice = '#a3d1e4'
const white = '#f4ffff'
const gold = '#ffbf38'
const red = '#fa4534'

class HullPixels extends Pixels {
  scale: number

  constructor(ctx: CanvasRenderingContext2D, scale: number) {
    super(ctx)
    this.scale = scale
  }

  override box(color: string, x: number, y: number, w = 1, h = 1) {
    const left = Math.round(x * this.scale)
    const top = Math.round(y * this.scale)
    const width = Math.round((x + w) * this.scale) - left
    const height = Math.round((y + h) * this.scale) - top

    super.box(color, left, top, Math.max(1, width), Math.max(1, height))
  }

  row(center: number, count: number, pitch: number, draw: () => void) {
    for (const x of rowCenters(center, count, pitch, this.scale)) {
      this.ctx.save()
      this.ctx.translate(x, 0)
      draw()
      this.ctx.restore()
    }
  }
}

function ship(p: HullPixels) {
  // Signal mast, rigging, radar and funnel
  p.line(steel, 6, 31, 62, 8)
  p.line(steel, 64, 9, 103, 28)

  p.box(ink, 62, 0, 2, 20)
  p.box(ink, 55, 9, 17, 2)
  p.box(ink, 54, 7, 2, 3)
  p.box(ink, 71, 7, 2, 3)
  p.box(ink, 68, 4, 1, 13)
  p.box(white, 64, 11, 2, 5)

  p.box('#e46500', 43, 2, 11, 6)
  p.box('#ff8500', 47, 1, 15, 5)
  p.box('#ffa344', 53, 1, 9)

  p.box(ink, 35, 13, 2, 17)
  p.box(ink, 31, 18, 10, 2)
  p.box(ink, 39, 16, 11, 13)
  p.box(steel, 40, 18, 9, 8)
  p.box(ice, 46, 18, 3, 6)
  p.box(red, 40, 20, 9, 3)
  p.box('#ff9257', 46, 20, 3, 3)

  p.box(ink, 81, 10, 1, 15)
  p.box(ink, 79, 13, 5)

  // Stepped superstructure
  p.box(ink, 29, 25, 64, 9)
  p.box(steel, 31, 26, 60, 6)
  p.box(ink, 51, 21, 32, 8)
  p.box(ice, 53, 22, 28, 8)
  p.box(steel, 53, 22, 8, 8)
  p.box(white, 61, 22, 20, 2)

  p.box(ink, 51, 14, 30, 9)
  p.box(ink, 49, 13, 34, 3)
  p.box(white, 50, 13, 32)

  p.row(66, 4, 7, () => {
    p.box('#227ca8', -2, 16, 4, 4)
    p.box('#86f3ff', -2, 16, 4, 2)
  })

  p.box(white, 52, 21, 28)
  p.box(ice, 40, 25, 51, 5)
  p.box(white, 40, 25, 51)
  p.row(65, 7, 7, () => p.box(ink, -1.5, 26, 3, 2))

  for (const x of [13, 97]) {
    const back = x < 60
    p.line(ink, x + 5, 26, x + (back ? -10 : 24), 21, 3)
    p.line(ice, x + 5, 26, x + (back ? -10 : 24), 21)
    p.box(ink, x, 26, 14, 3)
    p.box(ink, x + 2, 24, 10, 4)
    p.box(ice, x + 2, 26, 10, 3)
    p.box(white, x + 3, 25, 8)
    p.box(steel, x + 1, 27, 5, 3)
  }

  // Stop the bridge and turret outlines above the rail so it stays one pixel thick.
  p.row(62, 19, 6, () => p.box(ink, 0, 29, 1, 3))
  p.box(ink, 2, 29, 121)
  p.box(ink, 1, 24, 1, 10)
  p.box(ink, 122, 23, 1, 8)

  // Hull, waterline and pennant number
  for (let y = 0; y < 16; y++) {
    const x = Math.floor(y * 0.8)
    p.box(ink, x, 32 + y, 125 - x - Math.floor(y * 1.13))

    if (y > 1 && y < 14) {
      const color = y < 4 ? white : y < 8 ? '#769bbb' : y < 11 ? steel : '#c82c33'
      p.box(color, x + 3, 32 + y, 119 - x - Math.floor(y * 1.13))
    }
  }

  p.box(ink, 99, 31, 28, 3)
  p.box(white, 106, 33, 18)
  p.box(red, 15, 43, 92, 2)
  p.box('#ff7941', 62, 43, 31)

  p.box(ink, 14, 37, 68, 5)

  p.row(48, 8, 8, () => {
    p.box(gold, -2, 38, 4, 3)
    p.box('#ffea91', -2, 38, 4)
  })

  p.box(white, 88, 36, 5, 6)
  p.box(steel, 90, 37, 1, 4)
  p.box(white, 95, 36, 5, 2)
  p.line(white, 98, 38, 96, 40, 2)
  p.box(ink, 111, 36, 3, 2)
}

const liveries = {
  patrol: ['#537a9a', '#a1cce0', '#ffb529'],
  scout: ['#207e9b', '#76ede3', '#49f9e5'],
  armor: ['#625c89', '#bbb7e6', '#ff9b29'],
  raider: ['#43537c', '#79a5c5', '#ff5b3e'],
  boss: ['#413956', '#96748e', '#ff4733'],
} as const

const flagships = {
  bay: liveries.boss,
  port: ['#9d292f', '#ff9866', '#ffcc39'],
  ice: ['#3284bf', '#e5feff', '#76faff'],
  trench: ['#322766', '#9e6bde', '#42ffbc'],
  storm: ['#263c6a', '#7b97bd', '#ffdc35'],
  lava: ['#592540', '#cb5251', '#ff9b16'],
} as const

export function drawSubmarineHull(p: Pick<Pixels, 'box'>, scale: number, interior: Pick<Path2D, 'rect'>) {
  const left = Math.round(11 * scale)
  const top = Math.round(13 * scale)
  const width = Math.round(100 * scale) - left
  const height = Math.round(38 * scale) - top

  // A short level deck joins the two elliptical ends without square shoulders.
  const rx = width / 2 - Math.round(8 * scale)
  const ry = height / 2
  const stroke = Math.max(1, Math.round(2 * scale))
  const edge = (dy: number) => rx * (1 - Math.sqrt(1 - (dy / ry) ** 2))

  for (let y = 0; y < height; y++) {
    const dy = Math.abs(y + 0.5 - ry)
    const x = Math.round(edge(dy))

    p.box(ink, left + x, top + y, width - 2 * x)
    if (y < stroke || y >= height - stroke) continue

    // Fit a circular brush inside the ellipse. Shrinking both radii thins the sloping edges.
    let inset = x + stroke

    for (let d = 1; d <= stroke; d++) {
      const reach = Math.sqrt(stroke ** 2 - d ** 2)
      inset = Math.max(inset, Math.round(edge(dy + d) + reach))
    }

    interior.rect(left + inset, top + y, width - 2 * inset, 1)
  }
}

function submarine(pixels: Pixels, scale: number, kind: Kind, sea: Sea) {
  const p = new HullPixels(pixels.ctx, scale)
  const [base, light, stripe] = kind === 'boss' ? flagships[sea] : liveries[kind]
  const heavy = kind === 'boss' || kind === 'armor'

  p.box(ink, 4, 24, 17, 4)

  for (const y of [17, 28]) {
    p.box(ink, 1, y, 5, 8)
    p.box(gold, 2, y + 1, 3, 6)
    p.box('#fff29c', 2, y + 1, 1, 4)
  }

  p.box(ink, 0, 24, 8, 4)
  p.box(steel, 1, 25, 6, 2)

  for (let i = 0; i < 12; i++) {
    p.box(ink, 8 + i, 11 + i, 5, 27 - 2 * i)
    if (i > 0) p.box(base, 8 + i, 13 + i, 3, 23 - 2 * i)
  }

  p.box(stripe, 9, 16, 4, 3)

  p.box(ink, 53, 1, 4, 12)
  p.box(ink, 54, 1, 9, 4)
  p.box(light, 54, 2, 6)
  p.box(stripe, 61, 2, 2, 2)
  p.box(ink, 45, 4, 2, 9)

  p.box(ink, 40, 9, 23, 10)
  p.box(ink, 44, 7, 15, 3)
  p.box(base, 42, 10, 19, 7)
  p.box(light, 44, 9, 15, 2)
  p.box(ink, 44, 10, 17, 5)
  p.row(52.5, 3, 5, () => p.box(stripe, -1.5, 11, 3, 2))

  if (heavy) {
    p.box(ink, 28, 1, 2, 17)
    p.box(ink, 24, 4, 10, 3)
    p.box(ink, 25, 10, 13, 7)
    p.box(light, 27, 11, 9, 3)
    p.box(ink, 67, 11, 10, 7)
    p.line(ink, 72, 12, 83, 8, 2)
  }

  if (kind === 'boss' && (sea === 'port' || sea === 'ice' || sea === 'lava')) {
    const count = sea === 'lava' ? 6 : 3

    for (let i = 0; i < count; i++) {
      const x = i < 3 ? 66 + i * 7 : 9 + i * 7
      p.line(ink, x, 15, x - 5, 5, 4)
      p.line(sea === 'ice' ? white : stripe, x + 1, 14, x - 4, 6, 2)
    }
  }

  const interior = new Path2D()
  drawSubmarineHull(pixels, scale, interior)
  p.ctx.save()
  p.ctx.clip(interior)
  p.box(light, 11, 13, 89, 10)
  p.box(base, 11, 23, 89, 6)
  p.box('#122e51', 11, 29, 89, 9)
  p.oval(light, 56, 21, 39, 6)
  p.oval('#122e51', 55, 29, 39, 6)
  p.box(white, 40, 16, 32)
  p.box('#254968', 11, 33, 89, 5)

  p.box(stripe, 21, 27, 72, 2)
  p.box(ink, 33, 19, 2, 13)
  p.box(stripe, 35, 16, 4, 17)

  const ghost = kind === 'boss' && sea === 'trench'
  if (ghost) p.box(ink, 40, 18, 43, 9)

  p.row(62, ghost ? 3 : 4, ghost ? 14 : 11, () => {
    if (heavy) p.box(ink, -4, 18, 8, 9)
    p.box(ink, -4, 20, 8, 4)
    p.box(ink, -3, 19, 6, 6)
    p.box(ink, -2, 18, 4, 8)

    if (ghost) {
      p.oval(stripe, 0, 22, 5, 3)
      p.box(ink, -1, 19, 2, 7)
    } else {
      p.box(stripe, -2, 20, 4, 4)
      p.box(stripe, -2.5, 21, 5, 2)
      p.box('#fff7be', -1.5, 20, 3, 2)
    }
  })

  p.box(ink, 84, 22, 9, 4)
  p.box(stripe, 86, 23, 5, 2)
  p.box(white, 83, 19, 4)
  p.box(ink, 84, 29, 5)

  if (kind === 'boss' && sea === 'storm') {
    p.row(61, 3, 13, () => {
      p.line(stripe, -6, 30, -1, 33, 2)
      p.line(stripe, -1, 33, 4, 30, 2)
    })
  } else if (kind === 'raider' || kind === 'boss') {
    p.row(61, 4, 9, () => p.line(stripe, -2, 33, 1, 30, 2))
  }

  p.ctx.restore()

  // The stern plane crosses the rim in front of the hull.
  p.box(ink, 10, 22, 20, 6)
  p.box(base, 10, 23, 19, 3)
  p.box(light, 11, 23, 16)
}

export function drawCharge(p: Pick<Pixels, 'box'>, width: number, height: number) {
  const mid = width / 2
  const stroke = Math.max(1, Math.round(width / 11))
  const shoulder = Math.round(height * 0.3)
  const band = Math.round(height * 0.55)
  const nose = height - 3 * stroke
  const half = mid - stroke
  const tip = Math.max(1, half - 3 * stroke)
  const fin = Math.max(2 * stroke + 1, Math.round(width * 0.36))

  const bar = (color: string, y: number, radius: number, h: number) =>
    p.box(color, mid - radius, y, radius * 2, h)

  for (const x of [0, width - fin]) {
    p.box(ink, x, 0, fin, shoulder)
    p.box(gold, x + stroke, stroke, fin - 2 * stroke, shoulder - 2 * stroke)
  }

  bar(ink, shoulder - stroke, mid, stroke)
  bar(ink, shoulder, half, nose - shoulder)
  bar(ink, nose, half - stroke, stroke)
  bar(ink, nose + stroke, tip + stroke, 2 * stroke)
  bar('#eb771b', shoulder, half - stroke, nose - shoulder)

  bar(gold, shoulder, half - 2 * stroke, nose + stroke - shoulder)
  bar(gold, nose + stroke, tip, stroke)
  bar('#fff2a5', shoulder + stroke, half - 2 * stroke, stroke)
  bar(ink, band, half, stroke)
}

export function drawMine(p: Pick<Pixels, 'box'>, size: number, tip: number) {
  const scale = size / 24
  const center = size / 2
  const border = Math.max(1, Math.round(scale))

  const disk = (color: string, radius: number, drop = 0) => {
    // Sample pixel centers so the casing is symmetric on odd and even canvases.
    const r = radius * scale

    for (let y = 0; y < size; y++) {
      const dy = y + 0.5 - center
      if (Math.abs(dy) >= r) continue
      const left = Math.round(center - Math.sqrt(r * r - dy * dy))
      p.box(color, left, y + drop, size - 2 * left)
    }
  }

  disk(ink, 9.5)
  disk('#52628a', 7.5)
  disk('#2b294a', 6.5, border)
  p.box('#b4dfef', Math.round(8 * scale), Math.round(6 * scale), Math.round(5 * scale), border)
  p.box('#b4dfef', Math.round(6 * scale), Math.round(8 * scale), tip, tip)

  disk('#a71735', 4.5, border)
  disk('#ff4130', 3.5)
  disk('#ffe574', 1.7)

  // Stamp all eight caps last so the casing cannot clip their inner corners.
  const cap = tip + 2 * border
  const reach = (size - cap) / 2

  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4
    const x = reach + Math.round(Math.cos(a) * reach)
    const y = reach + Math.round(Math.sin(a) * reach)

    p.box(ink, x, y, cap, cap)
    p.box('#fd845f', x + border, y + border, tip, tip)
  }
}

function seeker(p: Pixels) {
  const violet = '#a54cff'
  const pink = '#ff96ff'

  p.box(ink, 10, 0, 4, 21)
  p.box(ink, 8, 2, 8, 18)
  p.box(ink, 6, 6, 12, 12)

  for (let i = 0; i < 5; i++) {
    p.box(ink, 5 - i, 11 + i, 14 + i * 2, 7)
    p.box(violet, 6 - i, 13 + i, 12 + i * 2, 3)
  }

  p.box(pink, 10, 3, 4, 5)
  p.box(white, 11, 2, 2, 5)
  p.box(violet, 8, 7, 8, 11)
  p.box('#521477', 13, 8, 3, 10)
  p.box(white, 9, 8, 2, 8)
  p.box(ink, 8, 10, 8, 3)
  p.box(pink, 9, 11, 6)
  p.box(pink, 10, 19, 4, 3)
  p.box(white, 11, 19, 2, 5)
}

const specials = ['fan', 'split', 'shard', 'hover', 'cross'] as const

export const shotColors: Record<Shot, number> = {
  mine: 0xff3928, seeker: 0xef45ff, fan: 0xff8a21, split: 0x54efff,
  shard: 0x54efff, hover: 0x48ff9b, cross: 0xffdf35,
}

function special(p: Pixels, shot: typeof specials[number]) {
  const color = `#${shotColors[shot].toString(16)}`

  if (shot === 'hover') {
    p.oval(ink, 12, 12, 10)
    p.oval(color, 12, 12, 8)
    p.oval('#123554', 12, 12, 5)
    p.box(ink, 0, 9, 24, 6)
    p.box(color, 1, 11, 22, 2)
    p.box(white, 10, 5, 4, 4)
  } else if (shot === 'split' || shot === 'shard') {
    for (const x of shot === 'split' ? [7, 17] : [12]) {
      for (let y = 1; y <= 21; y++) {
        const half = 5 - Math.floor(Math.abs(y - 11) / 2)
        p.box(ink, x - half - 1, y, half * 2 + 3)
        if (half > 0) p.box(color, x - half + 1, y, half * 2 - 1)
      }

      p.box(white, x - 1, 7, 2, 7)
    }
  } else {
    for (const sign of [-1, 1]) {
      p.line(ink, 9, 2, 9 + sign * 8, 14, 6)
      p.line(color, 11, 4, 11 + sign * 8, 15, 3)
    }

    p.box(ink, 9, 6, 7, 17)
    p.box(shot === 'fan' ? '#ff5735' : color, 11, 9, 3, 12)
    p.box(white, 11, 4, 3, 7)
  }
}

export function makeVessels(scene: Scene, shipScale: number, subScale: (kind: Kind) => number, sea: Sea = 'bay') {
  const zoom = scene.cameras.main.zoom
  const scale = shipScale * zoom

  texture(scene, 'ship', Math.round(128 * scale), Math.round(48 * scale),
    p => ship(new HullPixels(p.ctx, scale)))

  for (const kind of Object.keys(boats) as Kind[]) {
    const size = subScale(kind) * zoom
    texture(scene, kind, Math.round(100 * size), Math.round(38 * size),
      p => submarine(p, size, kind, sea))
  }
}

export function makeCharge(scene: Scene, unit: number) {
  const size = unit * scene.cameras.main.zoom
  const width = 2 * Math.max(4, Math.round(7 * size))
  const height = 2 * Math.max(6, Math.round(10 * size))
  texture(scene, 'charge', width, height, p => drawCharge(p, width, height))
}

export function makeMines(scene: Scene, mineScale: number) {
  const scale = mineScale * scene.cameras.main.zoom
  const tip = Math.max(1, Math.round(2 * scale))

  // Match the parity of the texture and tip widths to center the four axial caps.
  const size = 2 * Math.max(6, Math.round(11 * scale)) + tip

  texture(scene, 'mine', size, size, p => drawMine(p, size, tip))
  if (scene.textures.exists('seeker')) return

  texture(scene, 'seeker', 24, 24, seeker)
  for (const shot of specials) texture(scene, shot, 24, 24, p => special(p, shot))
}
