import { CanvasTexture, Mesh, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three'

import { relief } from '../render/relief.ts'
import { polished } from '../render/surface.ts'
import { arcRadius, halfLength, halfWidth, hoopX } from '../simulation/court.ts'
import { Random } from '../simulation/random.ts'

// Pixels per metre of floor.
const scale = 128

export type Painter = (ctx: CanvasRenderingContext2D, width: number, height: number, random: Random) => void

export interface FloorStyle {
  surface: Painter
  // The lane and its half circle, the two rings at mid-court, a wash inside the arc, and the lines.
  key: string
  ring: string
  middle: readonly [string, string]
  wash: string
  line: string
  // Share of the paint that has worn away.
  wear?: number
  // How deep its seams and grain are.
  depth?: number
  // Color of the shade where the floor meets the walls.
  shade?: string
  // Anything painted last, over the lines. Called with functions that turn metres into pixels.
  finish?: (ctx: CanvasRenderingContext2D, x: (metres: number) => number, z: (metres: number) => number, scale: number) => void
}

export function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, ctx: canvas.getContext('2d')! }
}

export function texture(canvas: HTMLCanvasElement, across = 1, down = 1) {
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(across, down)
  return map
}

// A bare surface with the lines of a street court painted over it.
export function floorMaps({ surface, key, ring, middle, wash, line, wear = 0.12, shade = '#0000', finish, depth = 1.4 }: FloorStyle) {
  const width = halfLength * 2 * scale
  const height = halfWidth * 2 * scale
  const random = new Random(41)
  const { canvas, ctx } = sheet(width, height)
  const px = (x: number) => (x + halfLength) * scale
  const pz = (z: number) => (z + halfWidth) * scale
  surface(ctx, width, height, random)
  const bumps = relief(canvas, depth, 2)

  const paint = sheet(width, height)
  const art = paint.ctx
  const disc = (x: number, radius: number, color: string) => {
    art.fillStyle = color
    art.beginPath()
    art.arc(px(x), pz(0), radius * scale, 0, Math.PI * 2)
    art.fill()
  }
  for (const end of [-1, 1]) {
    const inner = end * (halfLength - 5.6)
    disc(end * hoopX, arcRadius, wash)
    art.fillStyle = key
    art.fillRect(Math.min(px(inner), px(end * halfLength)), pz(-1.9), 5.6 * scale, 3.8 * scale)
    disc(inner, 1.5, ring)
  }
  disc(0, 1.75, middle[0])
  disc(0, 1.2, middle[1])

  art.strokeStyle = line
  art.lineWidth = 0.075 * scale
  const stroke = (draw: () => void) => { art.beginPath(); draw(); art.stroke() }
  stroke(() => art.rect(0.06 * scale, 0.06 * scale, width - 0.12 * scale, height - 0.12 * scale))
  stroke(() => { art.moveTo(px(0), 0); art.lineTo(px(0), height) })
  stroke(() => art.arc(px(0), pz(0), 1.75 * scale, 0, Math.PI * 2))
  for (const end of [-1, 1]) {
    const inner = end * (halfLength - 5.6)
    stroke(() => art.arc(px(end * hoopX), pz(0), arcRadius * scale, 0, Math.PI * 2))
    stroke(() => art.rect(Math.min(px(inner), px(end * halfLength)), pz(-1.9), 5.6 * scale, 3.8 * scale))
    stroke(() => art.arc(px(inner), pz(0), 1.5 * scale, 0, Math.PI * 2))
  }

  // Scuffs, longest in the direction of play.
  art.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 5200 * wear; i++) {
    art.globalAlpha = random.between(0.15, 0.75)
    art.beginPath()
    art.ellipse(random.next() * width, random.next() * height, random.between(3, 34), random.between(1.5, 7), random.between(-0.3, 0.3), 0, Math.PI * 2)
    art.fill()
  }
  ctx.drawImage(paint.canvas, 0, 0)
  finish?.(ctx, px, pz, scale)

  for (const [x, y, dx, dy] of [[0, 0, 0, 1], [0, 0, 1, 0], [width, 0, -1, 0]] as const) {
    const gradient = ctx.createLinearGradient(x, y, x + dx * scale * 0.9, y + dy * scale * 0.9)
    gradient.addColorStop(0, shade)
    gradient.addColorStop(1, `${shade.slice(0, 7)}00`)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
  }
  return { map: texture(canvas), ...bumps }
}

// `shine` is how clearly the floor shows whatever stands on it.
export function buildFloor(style: FloorStyle, roughness = 0.75, shine = 1) {
  const floor = new Mesh(new PlaneGeometry(halfLength * 2, halfWidth * 2), polished({ ...floorMaps(style), roughness }, shine))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  return floor
}

// Boards laid along x. `hue`, `rich` and `light` are the HSL of the wood, in degrees and percent.
export const planks = (hue: number, rich: number, light: number, board = 34): Painter => (ctx, width, height, random) => {
  for (let y = 0; y < height; y += board) {
    for (let x = -random.between(0, 300); x < width;) {
      const long = random.between(260, 560)
      ctx.fillStyle = `hsl(${hue + random.between(-4, 4)} ${rich + random.between(-6, 6)}% ${light + random.between(-4.5, 4.5)}%)`
      ctx.fillRect(x, y, long, board)
      ctx.strokeStyle = `hsl(${hue - 4} ${rich}% ${light - 11}% / 0.4)`
      ctx.lineWidth = 1.4
      for (let k = 0; k < 3; k++) {
        const grain = y + random.between(4, board - 4)
        ctx.beginPath()
        ctx.moveTo(x + random.between(0, 40), grain)
        ctx.bezierCurveTo(x + long * 0.3, grain + random.between(-4, 4), x + long * 0.6, grain + random.between(-4, 4), x + long - random.between(0, 40), grain)
        ctx.stroke()
      }
      ctx.fillStyle = `hsl(${hue - 6} ${rich}% ${light - 22}% / 0.75)`
      ctx.fillRect(x, y, 2.5, board)
      for (const nail of [9, board - 9]) ctx.fillRect(x + 8, y + nail, 3.5, 3.5)
      x += long
    }
    ctx.fillStyle = `hsl(${hue - 6} ${rich}% ${light - 24}% / 0.8)`
    ctx.fillRect(0, y, width, 2.5)
  }
}

// Courses of brick, for walls. The canvas repeats, so rows and columns divide it evenly.
export function bricks(hue: number, rich: number, light: number, mortar: string) {
  const { canvas, ctx } = sheet(512, 512)
  const random = new Random(12)
  ctx.fillStyle = mortar
  ctx.fillRect(0, 0, 512, 512)
  for (let row = 0; row < 16; row++) {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = `hsl(${hue + random.between(-5, 5)} ${rich + random.between(-8, 8)}% ${light + random.between(-6, 6)}%)`
      const x = i * 64 + (row % 2) * 32
      for (const wrap of [0, -512]) ctx.fillRect(x + wrap + 2, row * 32 + 2, 60, 28)
    }
  }
  return texture(canvas)
}
