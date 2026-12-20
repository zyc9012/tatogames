// This decorative layer is painted only on resize. The lobby has no game loop.
export function drawLandscape(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not draw the lobby landscape')

  new ResizeObserver(() => {
    const pixel = Math.max(1.6, canvas.clientHeight / 448, canvas.clientWidth / 900)
    canvas.width = Math.round(canvas.clientWidth / pixel)
    canvas.height = Math.round(canvas.clientHeight / pixel)
    paint(ctx, canvas.width, canvas.height)
  }).observe(canvas)
}

function paint(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const horizon = Math.round(h * 0.735)
  const night = '#0b0c25'
  let seed = 751

  const random = (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor(seed / 4294967296 * max)
  }

  function box(color: string, x: number, y: number, width = 1, height = 1) {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height))
  }

  function glow(x: number, y: number, radius: number, color: string) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, color.slice(0, 7) + '00')
    ctx.fillStyle = gradient
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  function star(x: number, y: number, color: string) {
    box(color, x - 2, y, 5)
    box(color, x, y - 3, 1, 7)
    box('#fffbe4', x, y - 1, 1, 3)
  }

  const sky = ctx.createLinearGradient(0, 0, 0, horizon)
  sky.addColorStop(0, '#100f2e')
  sky.addColorStop(0.32, '#2a2156')
  sky.addColorStop(0.64, '#694792')
  sky.addColorStop(0.91, '#ed859b')
  sky.addColorStop(1, '#ffbc8a')

  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, horizon)

  for (let i = 0; i < w * h / 610; i++) {
    const x = random(w)
    const y = random(horizon * 0.76)

    if (i % 34 === 0) star(x, y, i % 3 ? '#f8ce80' : '#bbb6ff')
    else box(i % 3 ? '#dbcbff70' : '#fde9ccbb', x, y)
  }

  const mx = Math.round(w * 0.125)
  const my = Math.round(h * (w < h ? 0.083 : 0.162))
  const moon = Math.round(Math.min(18, w / 33, h / 21))

  glow(mx, my, moon * 3.5, '#ffa07d4a')

  for (let y = -moon; y <= moon; y++) {
    const edge = Math.round(Math.sqrt((moon + 0.2) ** 2 - y ** 2))
    const cut = Math.sqrt(Math.max(0, moon ** 2 - (y + moon * 0.36) ** 2))
    const span = Math.min(edge, Math.round(moon * 0.52 - cut)) + edge
    if (span > 0) box(y > moon * 0.56 ? '#ffbe6e' : '#fff1ae', mx - edge, my + y, span)
  }

  star(mx + moon, my - moon / 2, '#ffe082')

  // A bank of stepped clouds frames each side of the sky.
  for (let i = 0; i < 18; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const y = Math.round(h * (0.285 + i * 0.022)) + random(9)
    const width = Math.round(w * 0.16 + random(w * 0.19))
    const x = side === 1 ? 0 : w
    const light = i < 8 ? '#9766ab66' : '#ffa3ad85'
    const shadow = i < 8 ? '#493478' : '#85559d'

    for (let dx = 0; dx < width; dx += 3) {
      const puff = Math.cos(dx / 11 + i) * 6 + Math.sin(dx / 5 + i) * 2
      const rise = Math.round((1 - dx / width) * (13 + puff) / 2) * 2
      if (rise < 2) continue

      const px = x + side * dx

      box(shadow, px, y - rise, side * 3, rise)
      box(light, px, y - rise, side * 3, 2)
    }

    box(light, x + side * width * 0.4, y, side * width * 0.6)
    box(light, x + side * (width + 5), y - 4, side * (6 + random(20)))
  }

  function pine(x: number, y: number, size: number, color: string) {
    const trunk = Math.max(1, Math.floor(size / 28))
    box(color, x - trunk / 2, y - size, trunk, size)

    for (let j = 2; j < size * 0.91; j += 2) {
      const branch = 1 + Math.floor(j * (0.11 + (j % (size / 7)) / size * 0.88))
      box(color, x - branch, y - size + j, branch * 2 + 1, 2)
      box(color, x - branch - random(2), y - size + j + 2, branch * 2 + random(3))
    }
  }

  const ridges = ['#aa639a', '#714c92', '#45367e', '#2a275d', '#1a1941']

  for (const [layer, color] of ridges.entries()) {
    let noise = 0

    for (let x = 0; x < w; x += 2) {
      const edge = Math.abs(2 * x / w - 1)
      noise = noise * 0.9 + random(5) - 2

      const peak = 0.077 + 0.16 * edge ** 2 + Math.sin(x / 35 + layer * 2.3) * 0.037
        + Math.cos(x / 14 + layer) * 0.018 - layer * 0.031
      const top = horizon - Math.max(1, Math.round(h * peak + noise))

      box(color, x, top, 2, horizon - top)
      if (layer > 1 && top < horizon - 2 && random(4) === 0) pine(x, top + 1, 4 + random(9), color)
    }
  }

  const water = ctx.createLinearGradient(0, horizon, 0, h)
  water.addColorStop(0, '#c17ea7')
  water.addColorStop(0.25, '#514384')
  water.addColorStop(0.7, '#201d4e')
  water.addColorStop(1, night)

  ctx.fillStyle = water
  ctx.fillRect(0, horizon, w, h - horizon)

  for (let i = 0; i < w * 1.6; i++) {
    const y = random(h - horizon)
    const x = random(w)
    const light = Math.abs(x - w * 0.48) < random(w * 0.17) && y < h * 0.15
    box(light ? '#ffc0a366' : i % 2 ? '#c9baff42' : '#12154555', x, horizon + y, 3 + random(22))
  }

  for (let i = 0; i < 66; i++) {
    const x = Math.round(w * 0.16 + random(w * 0.66))
    const size = random(6)

    box('#30234b', x, horizon - size, 4 + random(7), size)
    box('#ffba6f', x, horizon - 2, 2)
    box('#ff997e88', x, horizon + 2 + random(5), 3)
  }

  for (const side of [1, -1]) {
    const edge = side === 1 ? 0 : w

    for (let i = 0; i <= w * 0.35; i += 2) {
      const x = edge + i * side
      const size = 1 - i / (w * 0.35)
      const y = horizon + Math.round(h * 0.061 - size * h * 0.055)

      box('#19173f', x, y, 3, horizon + h * 0.065 - y)
      if (random(3) === 0) pine(x, y + 1, Math.round(6 + size ** 2 * random(h * 0.26)), '#19173f')
    }

    for (let i = 0; i < w * 0.45; i += 2) {
      const x = edge + i * side
      const y = h - Math.round(h * 0.15 * (1 - i / (w * 0.45)) ** 1.5 + 3 * Math.sin(i * 0.13)) - random(4)

      box(night, x, y, 3, h - y)
      box('#302452', x, y, 3, 2)

      if (i < w * 0.14 && random(6) < 2) {
        pine(x, y + 2, Math.round(12 + (1 - i / (w * 0.14)) * (h * 0.14 + random(h * 0.22))), night)
      }

      if (random(18) === 0) {
        glow(x, y - 5, 7, '#ffab564d')
        box('#ffe28c', x, y - 5, 2, 2)
      }
    }
  }
}
