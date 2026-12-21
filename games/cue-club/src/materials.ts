import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

export const paints = ['#fff9e8', '#ffba0a', '#1154b0', '#d11724', '#67307e', '#f46815', '#08705d', '#812135', '#11121a']
export const snookerPaints = ['#fff9e8', '#d41024', '#ffda18', '#008e48', '#99512b', '#1255d1', '#ff90ab', '#101017']

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function texture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Cannot create a pool texture')
  paint(ctx)

  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8

  return map
}

export function grain(ctx: CanvasRenderingContext2D, strength: number) {
  const { width, height } = ctx.canvas
  const image = ctx.getImageData(0, 0, width, height)
  const data = image.data
  const rand = random(177)

  for (let i = 0; i < data.length; i += 4) {
    const change = (rand() - 0.5) * strength
    data[i] = data[i]! + change
    data[i + 1] = data[i + 1]! + change
    data[i + 2] = data[i + 2]! + change
  }

  ctx.putImageData(image, 0, 0)
}

export function timber(light = false) {
  const map = texture(512, 1024, ctx => {
    const rand = random(51)

    ctx.fillStyle = light ? '#e6b47a' : '#71351e'
    ctx.fillRect(0, 0, 512, 1024)

    for (let i = 0; i < 2400; i++) {
      const x = rand() * 512
      const w = rand() ** 5 * 5 + 0.25
      ctx.fillStyle = rand() < 0.63 ? '#3c130a' : '#ffd89e'
      ctx.globalAlpha = (light ? 0.11 : 0.16) * rand()
      ctx.beginPath()

      for (let y = 0; y <= 1024; y += 8) {
        const t = y * Math.PI / 512
        const wave = 3 * Math.sin(t + x * 0.04) + 2 * Math.sin(3 * t + x * 0.03)
        ctx.lineTo(x + wave, y)
      }

      ctx.lineTo(x + w, 1024)
      ctx.lineTo(x + w, 0)
      ctx.fill()
    }

    ctx.globalAlpha = 1
    grain(ctx, 9)
  })

  map.wrapS = map.wrapT = RepeatWrapping
  return map
}

function paintCueDots(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas
  const size = 11
  ctx.fillStyle = paints[3]!

  // Two staggered triangles form a regular octahedron away from the UV poles.
  // Widen the decals to compensate for horizontal compression at this latitude.
  const latitude = Math.asin(1 / Math.sqrt(3))
  for (const row of [-1, 1]) {
    const y = height * (0.5 - row * latitude / Math.PI)
    const offset = row > 0 ? 0.25 : 0.75

    for (let i = 0; i < 3; i++) {
      const x = width * (i + offset) / 3
      ctx.beginPath()
      ctx.ellipse(x, y, size / Math.cos(latitude), size, 0, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
}

export function ballPaint(id: number, cueDots = false) {
  return texture(512, 256, ctx => {
    const ivory = paints[0]!
    ctx.fillStyle = ivory
    ctx.fillRect(0, 0, 512, 256)
    if (!id) {
      if (cueDots) paintCueDots(ctx)
      return
    }

    ctx.fillStyle = paints[id > 8 ? id - 8 : id]!
    if (id > 8) ctx.fillRect(0, 78, 512, 100)
    else ctx.fillRect(0, 0, 512, 256)

    // Opposite equatorial decals on the sphere's equirectangular map.
    for (const x of [128, 384]) {
      ctx.fillStyle = ivory
      ctx.beginPath()
      ctx.arc(x, 128, 33, 0, 2 * Math.PI)
      ctx.fill()

      ctx.fillStyle = '#13111b'
      ctx.textAlign = 'center'
      ctx.font = `bold ${id >= 10 ? 36 : 42}px Arial, sans-serif`
      ctx.fillText(String(id), x, id >= 10 ? 141 : 143)
      if (id === 6 || id === 9) ctx.fillRect(x - 11, 147, 22, 2.5)
    }
  })
}

export function softShadow() {
  return texture(128, 128, ctx => {
    const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    fade.addColorStop(0, '#010210f5')
    fade.addColorStop(0.17, '#020617c4')
    fade.addColorStop(0.36, '#03071970')
    fade.addColorStop(0.63, '#0a0d301c')
    fade.addColorStop(1, '#0a0d3000')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 128, 128)
  })
}
