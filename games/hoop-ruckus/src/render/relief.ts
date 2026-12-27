import { CanvasTexture, NoColorSpace, RepeatWrapping } from 'three'

function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true })! }
}

// Reads a painted surface as if dark meant deep, which suits seams and grout, and returns its
// bumps and how rough each spot is. Every board or slab gets a sheen of its own this way.
export function relief(source: HTMLCanvasElement, depth: number, shrink = 1) {
  const width = source.width / shrink
  const height = source.height / shrink
  const small = sheet(width, height)
  small.ctx.drawImage(source, 0, 0, width, height)
  const { data } = small.ctx.getImageData(0, 0, width, height)
  const level = new Float32Array(width * height)
  for (let i = 0; i < level.length; i++) level[i] = (data[i * 4]! * 0.3 + data[i * 4 + 1]! * 0.6 + data[i * 4 + 2]! * 0.1) / 255
  const mean = level.reduce((sum, value) => sum + value, 0) / level.length

  const bumps = small.ctx.createImageData(width, height)
  const gloss = small.ctx.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x
      const across = level[y * width + Math.min(width - 1, x + 1)]! - level[y * width + Math.max(0, x - 1)]!
      const down = level[Math.min(height - 1, y + 1) * width + x]! - level[Math.max(0, y - 1) * width + x]!
      const rough = 0.62 + 1.5 * (mean - level[at]!) + 0.25 * Math.abs(across + down)
      bumps.data.set([128 - 127 * across * depth, 128 + 127 * down * depth, 255, 255], at * 4)
      // Three.js reads roughness from green.
      gloss.data.set([0, 255 * Math.min(1, Math.max(0.35, rough)), 0, 255], at * 4)
    }
  }

  const map = (image: ImageData) => {
    const { canvas, ctx } = sheet(width, height)
    ctx.putImageData(image, 0, 0)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = NoColorSpace
    texture.anisotropy = 8
    texture.wrapS = texture.wrapT = RepeatWrapping
    return texture
  }
  return { normalMap: map(bumps), roughnessMap: map(gloss) }
}
