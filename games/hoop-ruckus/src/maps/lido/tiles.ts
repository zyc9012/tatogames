import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three'

import { arcRadius, halfLength, halfWidth, hoopX } from '../../simulation/court.ts'
import { Random } from '../../simulation/random.ts'

// Mosaic tiles are a quarter of a metre wide throughout the pool.
export const tile = 0.25
const scale = 128
const pixels = tile * scale

function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, ctx: canvas.getContext('2d')! }
}

function texture(canvas: HTMLCanvasElement, color = true) {
  const map = new CanvasTexture(canvas)
  map.colorSpace = color ? SRGBColorSpace : NoColorSpace
  map.anisotropy = 8
  return map
}

function mosaic(ctx: CanvasRenderingContext2D, width: number, height: number, size: number, random: Random, hue = 180) {
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const shade = random.next()
      ctx.fillStyle = `hsl(${hue - 3 + shade * 6} ${44 + shade * 8}% ${46 + random.next() * 5}%)`
      ctx.fillRect(x, y, size, size)
    }
  }
}

function grout(ctx: CanvasRenderingContext2D, width: number, height: number, size: number, color: string, thickness: number) {
  ctx.fillStyle = color
  for (let x = 0; x <= width; x += size) ctx.fillRect(x - thickness / 2, 0, thickness, height)
  for (let y = 0; y <= height; y += size) ctx.fillRect(0, y - thickness / 2, width, thickness)
}

// The pool floor: old lane lines, then a street court painted straight over the
// tiles. Paint wears off one tile at a time, since that is how it chips.
export function floorTexture() {
  const width = halfLength * 2 * scale
  const height = halfWidth * 2 * scale
  const random = new Random(41)
  const { canvas, ctx } = sheet(width, height)
  const px = (x: number) => (x + halfLength) * scale
  const pz = (z: number) => (z + halfWidth) * scale

  mosaic(ctx, width, height, pixels, random)
  ctx.fillStyle = '#17497ab8'
  for (const z of [-4.5, -1.5, 1.5, 4.5]) {
    ctx.fillRect(px(-9.5), pz(z - tile / 2), 19 * scale, tile * scale)
    for (const x of [-9.5, 9.25]) ctx.fillRect(px(x), pz(z - 0.625), tile * scale, 1.25 * scale)
  }

  const paint = sheet(width, height)
  const art = paint.ctx
  art.lineCap = 'butt'

  for (const end of [-1, 1]) {
    // A warm wash inside the arc, then the key and its half circle.
    art.fillStyle = '#ffe3b04f'
    art.beginPath()
    art.arc(px(end * hoopX), pz(0), arcRadius * scale, 0, Math.PI * 2)
    art.fill()

    art.fillStyle = '#ff6a4dea'
    const inner = end * (halfLength - 5.6)
    art.fillRect(Math.min(px(inner), px(end * halfLength)), pz(-1.9), 5.6 * scale, 3.8 * scale)
    art.fillStyle = '#ffc93ce0'
    art.beginPath()
    art.arc(px(inner), pz(0), 1.5 * scale, 0, Math.PI * 2)
    art.fill()
  }

  art.fillStyle = '#ffc93ce6'
  art.beginPath()
  art.arc(px(0), pz(0), 1.75 * scale, 0, Math.PI * 2)
  art.fill()
  art.fillStyle = '#ff6a4df0'
  art.beginPath()
  art.arc(px(0), pz(0), 1.2 * scale, 0, Math.PI * 2)
  art.fill()

  art.strokeStyle = '#fff6e2'
  art.lineWidth = 0.075 * scale
  const line = (draw: () => void) => { art.beginPath(); draw(); art.stroke() }
  line(() => art.rect(0.06 * scale, 0.06 * scale, width - 0.12 * scale, height - 0.12 * scale))
  line(() => { art.moveTo(px(0), 0); art.lineTo(px(0), height) })
  line(() => art.arc(px(0), pz(0), 1.75 * scale, 0, Math.PI * 2))
  for (const end of [-1, 1]) {
    const inner = end * (halfLength - 5.6)
    line(() => art.arc(px(end * hoopX), pz(0), arcRadius * scale, 0, Math.PI * 2))
    line(() => art.rect(Math.min(px(inner), px(end * halfLength)), pz(-1.9), 5.6 * scale, 3.8 * scale))
    line(() => art.arc(px(inner), pz(0), 1.5 * scale, 0, Math.PI * 2))
  }

  art.globalCompositeOperation = 'destination-out'
  for (let y = 0; y < height; y += pixels) {
    for (let x = 0; x < width; x += pixels) {
      const wear = random.next()
      if (wear > 0.955) art.globalAlpha = 0.92
      else if (wear > 0.86) art.globalAlpha = 0.34
      else art.globalAlpha = random.next() * 0.12
      art.fillRect(x, y, pixels, pixels)
    }
  }
  ctx.drawImage(paint.canvas, 0, 0)
  grout(ctx, width, height, pixels, '#d8f3ea70', 2.5)

  // The drain that launches every tip-off.
  ctx.fillStyle = '#16333f'
  ctx.beginPath()
  ctx.arc(px(0), pz(0), 0.36 * scale, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#c9dde0'
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.lineWidth = 5
  for (let i = -2; i <= 2; i++) {
    const reach = Math.sqrt(0.32 ** 2 - (i * 0.115) ** 2) * scale
    ctx.beginPath()
    ctx.moveTo(px(i * 0.115), pz(0) - reach)
    ctx.lineTo(px(i * 0.115), pz(0) + reach)
    ctx.stroke()
  }

  // Grime and shade gather where the floor meets the walls.
  for (const [x, y, dx, dy] of [[0, 0, 0, 1], [0, 0, 1, 0], [width, 0, -1, 0]] as const) {
    const shade = ctx.createLinearGradient(x, y, x + dx * scale * 0.9, y + dy * scale * 0.9)
    shade.addColorStop(0, '#0b3a4a82')
    shade.addColorStop(1, '#0b3a4a00')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, width, height)
  }

  return texture(canvas)
}

// Four by four tiles, each set at a very slightly different angle, so the sun
// glints unevenly across the floor. Returns the normal and roughness maps.
export function tileRelief(across: number, down: number) {
  const size = 512
  const step = size / 4
  const random = new Random(9)
  const normal = sheet(size, size)
  const rough = sheet(size, size)
  const relief = normal.ctx.createImageData(size, size)
  const tilts = Array.from({ length: 16 }, () => [random.between(-0.035, 0.035), random.between(-0.035, 0.035)] as const)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [tx, ty] = tilts[Math.floor(y / step) * 4 + Math.floor(x / step)]!
      const u = x % step / step
      const v = y % step / step
      const edge = (t: number) => t < 0.055 ? -(1 - t / 0.055) : t > 0.945 ? (t - 0.945) / 0.055 : 0
      const at = (y * size + x) * 4
      relief.data[at] = 128 + 127 * (tx + edge(u) * 0.55)
      relief.data[at + 1] = 128 - 127 * (ty + edge(v) * 0.55)
      relief.data[at + 2] = 240
      relief.data[at + 3] = 255
    }
  }
  normal.ctx.putImageData(relief, 0, 0)

  for (let i = 0; i < 16; i++) {
    const level = Math.round(random.between(70, 104))
    rough.ctx.fillStyle = `rgb(${level} ${level} ${level})`
    rough.ctx.fillRect(i % 4 * step, Math.floor(i / 4) * step, step, step)
  }
  grout(rough.ctx, size, size, step, '#e0e0e0', 9)

  const maps = [texture(normal.canvas, false), texture(rough.canvas, false)] as const
  for (const map of maps) {
    map.wrapS = map.wrapT = RepeatWrapping
    map.repeat.set(across / 4, down / 4)
  }
  return { normalMap: maps[0], roughnessMap: maps[1] }
}

// Four metres of pool wall: small tiles under a mosaic wave and a dark waterline.
export function wallTexture() {
  const width = 1024
  const height = 384
  const size = 32
  const random = new Random(77)
  const { canvas, ctx } = sheet(width, height)
  mosaic(ctx, width, height, size, random, 184)

  // The wave repeats a whole number of times, so the texture tiles along the wall.
  for (let x = 0; x < width; x += size) {
    const crest = Math.round(Math.sin(x / width * Math.PI * 4) * 1.3)
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = ['#fff1cf', '#ffc93c', '#ff7a5a', '#1d5f8c'][row]!
      ctx.fillRect(x, (4 + crest + row) * size, size, size)
    }
  }
  ctx.fillStyle = '#17497a'
  ctx.fillRect(0, 0, width, size * 1.5)
  grout(ctx, width, height, size, '#e5f7ef66', 2)

  const shade = ctx.createLinearGradient(0, 0, 0, height)
  shade.addColorStop(0.45, '#06303f00')
  shade.addColorStop(1, '#06303f70')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)

  const map = texture(canvas)
  map.wrapS = RepeatWrapping
  return map
}

// Warm paving for the deck around the pool.
export function pavingTexture() {
  const size = 512
  const random = new Random(5)
  const { canvas, ctx } = sheet(size, size)
  ctx.fillStyle = '#c99f7a'
  ctx.fillRect(0, 0, size, size)

  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const shift = row % 2 * 64
      ctx.fillStyle = `hsl(${27 + random.next() * 8} ${44 + random.next() * 12}% ${74 + random.next() * 7}%)`
      for (const wrap of [0, -size]) {
        ctx.beginPath()
        ctx.roundRect(column * 128 + shift + wrap + 3, row * 128 + 3, 122, 122, 9)
        ctx.fill()
      }
    }
  }

  const map = texture(canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  return map
}
