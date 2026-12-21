import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

export const paints = ['#fff9e8', '#ffba0a', '#1154b0', '#d11724', '#67307e', '#f46815', '#08705d', '#812135', '#11121a']
export const snookerPaints = ['#fff9e8', '#d41024', '#ffda18', '#008e48', '#99512b', '#1255d1', '#ff90ab', '#101017']

export function feltColor(snooker: boolean) {
  return snooker ? 0x118057 : 0x1a60b6
}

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

let walnut: CanvasTexture | undefined

export function timber(light = false) {
  if (!light && walnut) return walnut

  const map = texture(512, 1024, ctx => {
    const rand = random(51)

    ctx.fillStyle = light ? '#eac28f' : '#803e22'
    ctx.fillRect(0, 0, 512, 1024)

    // The grain follows the long axis of the rail or shaft. Whole cycles
    // in Y keep the wavy growth rings continuous across the texture seam.
    for (let i = 0; i < 1700; i++) {
      const x = rand() * 512
      ctx.lineWidth = rand() ** 6 * 7 + 0.5
      ctx.strokeStyle = rand() < 0.58 ? '#3c130a' : '#ffdb9d'
      ctx.globalAlpha = (light ? 0.085 : 0.18) * rand()
      ctx.beginPath()

      for (let y = 0; y <= 1024; y += 16) {
        const t = y * Math.PI / 512
        const wave = 11 * Math.sin(t + x * 0.032) + 5 * Math.sin(3 * t + x * 0.06) + 1.5 * Math.sin(7 * t + x * 0.1)
        ctx.lineTo(x + wave * (light ? 0.25 : 1), y)
      }

      ctx.stroke()
    }

    ctx.globalAlpha = 1
    const glaze = ctx.createLinearGradient(0, 0, 512, 0)
    glaze.addColorStop(0, '#1b080318')
    glaze.addColorStop(0.18, '#ffe2ac25')
    glaze.addColorStop(0.49, '#4816041b')
    glaze.addColorStop(0.72, '#ffd18a1f')
    glaze.addColorStop(1, '#1b080318')
    ctx.fillStyle = glaze
    ctx.fillRect(0, 0, 512, 1024)
    grain(ctx, 9)
  })

  map.wrapS = map.wrapT = RepeatWrapping
  if (!light) walnut = map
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
      ctx.strokeStyle = '#6b493258'
      ctx.lineWidth = 1.4
      ctx.stroke()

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
    fade.addColorStop(0, '#010210fa')
    fade.addColorStop(0.17, '#020617cc')
    fade.addColorStop(0.36, '#03071956')
    fade.addColorStop(0.63, '#0a0d3016')
    fade.addColorStop(1, '#0a0d3000')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 128, 128)
  })
}

export function shaftShadow() {
  return texture(64, 256, ctx => {
    const penumbra = ctx.createLinearGradient(0, 0, 64, 0)
    penumbra.addColorStop(0, '#04102500')
    penumbra.addColorStop(0.5, '#041025b5')
    penumbra.addColorStop(1, '#04102500')
    ctx.fillStyle = penumbra
    ctx.fillRect(0, 0, 64, 256)

    const falloff = ctx.createLinearGradient(0, 0, 0, 256)
    falloff.addColorStop(0, '#0000')
    falloff.addColorStop(0.12, '#0009')
    falloff.addColorStop(0.99, '#000f')
    falloff.addColorStop(1, '#0000')
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = falloff
    ctx.fillRect(0, 0, 64, 256)
  })
}
