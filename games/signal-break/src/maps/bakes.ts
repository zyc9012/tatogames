import { ImageLoader, LinearFilter, SRGBColorSpace, TextureLoader } from 'three'
import type { BakedLight } from '../render/baked.ts'

// Irradiance is stored in sRGB over this range, which keeps detail in the dark.
export const lightRange = 7

function bytes(image: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.drawImage(image, 0, 0)
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height)
  const out = new Uint8ClampedArray(data.length / 4)
  for (let i = 0; i < out.length; i++) out[i] = data[4 * i]!
  return out
}

// The files that the traced baker writes for a map.
export async function readBakes(files: Readonly<Record<'light' | 'slope' | 'probes' | 'shades', string>>) {
  const textures = new TextureLoader()
  const images = new ImageLoader()
  const [map, slope, probes, shades] = await Promise.all([
    textures.loadAsync(files.light), textures.loadAsync(files.slope), images.loadAsync(files.probes), images.loadAsync(files.shades),
  ])
  map.colorSpace = SRGBColorSpace
  map.channel = 2
  for (const t of [map, slope]) {
    // Charts touch one another, so smaller mips would mix unrelated faces.
    t.flipY = false
    t.generateMipmaps = false
    t.minFilter = LinearFilter
  }
  return { light: { map, slope, scale: lightRange } satisfies BakedLight, probes, shades: bytes(shades) }
}

export type Bakes = Awaited<ReturnType<typeof readBakes>>
