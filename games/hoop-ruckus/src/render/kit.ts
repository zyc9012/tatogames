import { CanvasTexture, SRGBColorSpace, type Texture } from 'three'

import type { TeamId } from '../simulation/roster.ts'
import { relief } from './relief.ts'
import { themes, type Theme } from './themes.ts'

// Regions of the kit texture as [u, v, width, height].
export const regions = {
  jersey: [0, 0.5, 1, 0.5],
  leg: [0, 0, 0.5, 0.5],
  seat: [0.5, 0, 0.5, 0.5],
} as const

const size = 1024
const half = size / 2

function wave(ctx: CanvasRenderingContext2D, y: number, height: number, amplitude: number, waves: number, phase = 0) {
  ctx.beginPath()
  for (let x = 0; x <= size; x += 8) ctx.lineTo(x, y + Math.sin(x / size * waves * 2 * Math.PI + phase) * amplitude)
  for (let x = size; x >= 0; x -= 8) ctx.lineTo(x, y + height + Math.sin(x / size * waves * 2 * Math.PI + phase) * amplitude)
  ctx.fill()
}

// The team's emblem on the chest and the back.
function emblem(ctx: CanvasRenderingContext2D, { emblem: path }: Theme, color: string, y: number, across: number) {
  const mark = new Path2D(path)
  ctx.fillStyle = color
  for (const x of [half, 0, size]) {
    ctx.save()
    ctx.translate(x - across / 2, y - across / 2)
    ctx.scale(across / 24, across / 24)
    ctx.fill(mark)
    ctx.restore()
  }
}

// What sets each jersey apart, painted over its base color.
const jerseys: Record<TeamId, (ctx: CanvasRenderingContext2D, kit: Theme) => void> = {
  puddle(ctx, kit) {
    ctx.fillStyle = kit.deep
    ctx.fillRect(0, 330, size, 182)
    ctx.fillStyle = kit.light
    wave(ctx, 292, 58, 13, 8)
    ctx.fillStyle = kit.trim
    wave(ctx, 268, 14, 13, 8)
    emblem(ctx, kit, kit.light, 196, 116)
  },

  // Rings spreading from the chest and the back, cut by a diagonal sash.
  deep(ctx, kit) {
    ctx.strokeStyle = kit.light
    for (const x of [half, 0, size]) {
      for (let r = 34; r < 210; r += 34) {
        ctx.lineWidth = 11 - r / 26
        ctx.globalAlpha = 1 - r / 260
        ctx.beginPath()
        ctx.arc(x, 215, r, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = kit.trim
    for (const x of [half, 0, size]) {
      ctx.beginPath()
      ctx.moveTo(x - 250, 512)
      ctx.lineTo(x - 186, 512)
      ctx.lineTo(x + 176, 0)
      ctx.lineTo(x + 112, 0)
      ctx.fill()
    }
  },

  // Washing on a sagging line, over a checked hem.
  liners(ctx, kit) {
    ctx.fillStyle = kit.light
    ctx.globalAlpha = 0.42
    for (let x = 0; x < size; x += 64) ctx.fillRect(x, 330, 32, 182)
    for (let y = 330; y < 512; y += 64) ctx.fillRect(0, y, size, 32)
    ctx.globalAlpha = 1
    ctx.strokeStyle = kit.light
    ctx.lineWidth = 6
    for (let x = 0; x < size; x += 256) {
      ctx.beginPath()
      ctx.moveTo(x, 252)
      ctx.quadraticCurveTo(x + 128, 306, x + 256, 252)
      ctx.stroke()
    }
    for (let i = 0; i < 16; i++) {
      const x = i * 64 + 32
      const y = 252 + 27 * (1 - ((x % 256 - 128) / 128) ** 2)
      ctx.fillStyle = [kit.trim, kit.light, kit.deep, '#ffd166'][i % 4]!
      ctx.beginPath()
      if (i % 2) ctx.roundRect(x - 19, y, 38, 46, 6)
      else {
        ctx.moveTo(x - 20, y)
        ctx.lineTo(x + 20, y)
        ctx.lineTo(x, y + 48)
      }
      ctx.fill()
    }
    emblem(ctx, kit, kit.light, 168, 122)
  },

  // Bright bands that a lamp would pick out, like a workman's vest.
  night(ctx, kit) {
    for (const y of [286, 404]) {
      ctx.fillStyle = kit.trim
      ctx.fillRect(0, y, size, 70)
      ctx.fillStyle = kit.light
      ctx.fillRect(0, y + 22, size, 26)
    }
    for (const x of [half - 190, half + 122, 122, size - 190]) {
      ctx.fillStyle = kit.trim
      ctx.fillRect(x, 0, 68, 300)
      ctx.fillStyle = kit.light
      ctx.fillRect(x + 21, 0, 26, 300)
    }
    emblem(ctx, kit, kit.light, 176, 118)
  },

  // Blossoms scattered over dark leaves.
  bloomers(ctx, kit) {
    const flower = new Path2D(kit.emblem)
    for (let i = 0; i < 40; i++) {
      const x = i * 263 % size
      const y = 60 + i * 149 % 440
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(i * 1.3)
      ctx.fillStyle = kit.deep
      ctx.beginPath()
      ctx.ellipse(0, 0, 34, 13, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    for (let i = 0; i < 26; i++) {
      const across = 40 + i % 3 * 16
      const x = 36 + i * 397 % (size - 72)
      const y = 60 + i * 211 % 400
      if ([half, 0, size].some(middle => Math.hypot(x - middle, y - 200) < 105)) continue
      ctx.save()
      ctx.translate(x - across / 2, y - across / 2)
      ctx.scale(across / 24, across / 24)
      ctx.fillStyle = i % 2 ? kit.trim : kit.light
      ctx.fill(flower)
      ctx.restore()
    }
    emblem(ctx, kit, kit.trim, 200, 150)
  },

  // A shelf of spines around the middle.
  bookends(ctx, kit) {
    const spines = [kit.trim, kit.light, kit.deep, '#2f6f73', '#d9825b', kit.light, '#3d4a7a']
    ctx.fillStyle = kit.deep
    ctx.fillRect(0, 300, size, 190)
    for (let x = 0, i = 0; x < size; i++) {
      const wide = Math.min(size - x, 26 + i * 17 % 26)
      const tall = 118 + i * 37 % 48
      ctx.fillStyle = spines[i % spines.length]!
      ctx.fillRect(x + 1, 478 - tall, wide - 2, tall)
      ctx.fillStyle = '#00000038'
      ctx.fillRect(x + 1, 478 - tall + 20, wide - 2, 7)
      ctx.fillRect(x + 1, 440, wide - 2, 7)
      x += wide
    }
    ctx.fillStyle = kit.trim
    ctx.fillRect(0, 474, size, 14)
    emblem(ctx, kit, kit.trim, 186, 142)
  },

  // Harlequin lozenges, dark on gold.
  understudies(ctx, kit) {
    for (let row = 0; row < 7; row++) {
      for (let i = 0; i < 9; i++) {
        const x = i * 128 + (row % 2 ? 64 : 0)
        const y = row * 85
        ctx.fillStyle = row % 2 ? kit.deep : '#d18f16'
        ctx.beginPath()
        ctx.moveTo(x, y - 82)
        ctx.lineTo(x + 58, y)
        ctx.lineTo(x, y + 82)
        ctx.lineTo(x - 58, y)
        ctx.fill()
      }
    }
    ctx.fillStyle = kit.light
    for (const x of [half, 0, size]) {
      ctx.beginPath()
      ctx.arc(x, 200, 92, 0, Math.PI * 2)
      ctx.fill()
    }
    emblem(ctx, kit, kit.deep, 200, 124)
  },

  // Odd squares of cloth held together with big stitches.
  seconds(ctx, kit) {
    const cloth = [kit.base, kit.light, kit.trim, '#e0a03c', kit.deep, '#7d8f5a']
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = cloth[(i * 5 + row * 3 + (i * row) % 4) % cloth.length]!
        ctx.fillRect(i * 128, row * 128, 128, 128)
      }
    }
    ctx.strokeStyle = '#fff6df'
    ctx.lineWidth = 5
    ctx.setLineDash([16, 12])
    ctx.beginPath()
    for (let x = 0; x <= size; x += 128) { ctx.moveTo(x, 0); ctx.lineTo(x, half) }
    for (let y = 128; y < half; y += 128) { ctx.moveTo(0, y); ctx.lineTo(size, y) }
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = kit.deep
    for (const x of [half, 0, size]) {
      ctx.beginPath()
      ctx.arc(x, 200, 90, 0, Math.PI * 2)
      ctx.fill()
    }
    emblem(ctx, kit, kit.light, 200, 140)
  },
}

// Soft folds in the cloth. `strength` is how dark they are.
function folds(ctx: CanvasRenderingContext2D, strength = 1) {
  ctx.lineCap = 'round'
  for (let i = 0; i < 26; i++) {
    const x = i * 157 % size
    const low = i % 2
    ctx.globalAlpha = Math.min(1, (i % 3 ? 0.11 : 0.12) * strength)
    ctx.strokeStyle = i % 3 ? '#000000' : '#ffffff'
    ctx.lineWidth = 10 + i % 4 * 5
    ctx.beginPath()
    ctx.moveTo(x, low ? half + 90 : 380)
    ctx.quadraticCurveTo(x + 26, low ? half + 260 : 430, x + (i % 5 - 2) * 14, low ? size - 60 : 486)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

// A fine athletic mesh over everything.
function mesh(ctx: CanvasRenderingContext2D, strength = 1) {
  ctx.globalAlpha = 0.07 * strength
  ctx.fillStyle = '#000000'
  for (let y = 0; y < size; y += 8) {
    for (let x = y / 8 % 2 * 4; x < size; x += 8) ctx.fillRect(x, y, 3, 3)
  }
  ctx.globalAlpha = 1
}

let woven: Texture | null = null

// The bumps of the folds and the mesh, which are the same on every kit.
export function weave() {
  if (woven) return woven
  // Drawn small and stretched, so that folds are round instead of cut out.
  const soft = document.createElement('canvas')
  soft.width = soft.height = size / 16
  const small = soft.getContext('2d')!
  small.fillStyle = '#808080'
  small.fillRect(0, 0, size, size)
  small.scale(1 / 16, 1 / 16)
  folds(small, 4)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(soft, 0, 0, size, size)
  mesh(ctx)
  const { normalMap, roughnessMap } = relief(canvas, 2.6)
  roughnessMap.dispose()
  return woven = normalMap
}

// Paints one team's jersey over the top half of a canvas and its shorts below.
// The jersey wraps once around, so x = 512 is the chest and the edges meet at the back.
export function kitTexture(team: TeamId) {
  const kit = themes[team]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = kit.base
  ctx.fillRect(0, 0, size, half)

  jerseys[team](ctx, kit)

  // Trim at the hem, the neck and around each arm.
  ctx.fillStyle = kit.trim
  ctx.fillRect(0, 488, size, 24)
  ctx.fillRect(0, 0, size, 44)
  ctx.strokeStyle = kit.trim
  ctx.lineWidth = 26
  for (const x of [size / 4, size * 3 / 4]) {
    ctx.beginPath()
    ctx.ellipse(x, 88, 92, 118, 0, 0, Math.PI * 2)
    ctx.stroke()
  }

  ctx.fillStyle = kit.shorts
  ctx.fillRect(0, half, size, half)
  ctx.fillStyle = kit.stripe
  for (const x of [half / 4, half * 3 / 4]) ctx.fillRect(x - 32, half, 64, half)
  for (const x of [half + half / 4, half + half * 3 / 4]) ctx.fillRect(x - 24, half, 48, half)
  ctx.fillRect(0, size - 34, half, 34)
  ctx.fillStyle = kit.trim
  ctx.fillRect(half, half, half, 60)

  folds(ctx)
  mesh(ctx)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
