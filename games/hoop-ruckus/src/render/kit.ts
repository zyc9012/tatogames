import { CanvasTexture, SRGBColorSpace } from 'three'

import type { TeamId } from '../simulation/roster.ts'

export const kits = {
  puddle: { base: '#ff5a43', deep: '#dc3b2e', trim: '#ffc93c', light: '#fff2d9', shorts: '#fff2d9', stripe: '#ff5a43' },
  deep: { base: '#4636b4', deep: '#2f2487', trim: '#b7f04a', light: '#8f7df2', shorts: '#2a2270', stripe: '#b7f04a' },
} as const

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

function droplet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.arc(x, y, r, -0.35, Math.PI + 0.35)
  ctx.quadraticCurveTo(x - r * 0.5, y - r * 1.2, x, y - r * 2.1)
  ctx.quadraticCurveTo(x + r * 0.5, y - r * 1.2, x + r * 0.94, y - r * 0.34)
  ctx.fill()
}

// Paints one team's jersey over the top half of a canvas and its shorts below.
// The jersey wraps once around, so x = 512 is the chest and the edges meet at the back.
export function kitTexture(team: TeamId) {
  const kit = kits[team]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = kit.base
  ctx.fillRect(0, 0, size, half)

  if (team === 'puddle') {
    ctx.fillStyle = kit.deep
    ctx.fillRect(0, 330, size, 182)
    ctx.fillStyle = kit.light
    wave(ctx, 292, 58, 13, 8)
    ctx.fillStyle = kit.trim
    wave(ctx, 268, 14, 13, 8)
    ctx.fillStyle = kit.light
    for (const x of [half, 0, size]) droplet(ctx, x, 210, 34)
  } else {
    // Rings spreading from the chest and the back, cut by a diagonal sash.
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
  }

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

  // Soft folds, then a fine athletic mesh over everything.
  ctx.lineCap = 'round'
  for (let i = 0; i < 26; i++) {
    const x = i * 157 % size
    const low = i % 2
    ctx.strokeStyle = i % 3 ? '#0000001c' : '#ffffff1f'
    ctx.lineWidth = 10 + i % 4 * 5
    ctx.beginPath()
    ctx.moveTo(x, low ? half + 90 : 380)
    ctx.quadraticCurveTo(x + 26, low ? half + 260 : 430, x + (i % 5 - 2) * 14, low ? size - 60 : 486)
    ctx.stroke()
  }
  ctx.fillStyle = '#00000012'
  for (let y = 0; y < size; y += 8) {
    for (let x = y / 8 % 2 * 4; x < size; x += 8) ctx.fillRect(x, y, 3, 3)
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
