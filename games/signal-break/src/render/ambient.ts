import { Data3DTexture, DataUtils, HalfFloatType, LinearFilter, type Color } from 'three'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'
import { square, type Extent } from '../maps/extent.ts'
import type { Point } from '../maps/geometry.ts'

// Each horizontal slice stores nine RGB spherical harmonic coefficients, the
// first unsigned.
const baseScale = 80, signedScale = 106

// What the baker has to know about the volume.
export function probeLayout({ east, south, bottom, top, eaves }: Extent) {
  return { width: east, depth: south, layers: top - bottom, stored: eaves - bottom, bottom, baseScale, signedScale }
}

export function probeDepth({ south }: Extent) {
  return 7 * (south + 2)
}

export function probeGrid(extent: Extent, image: HTMLImageElement) {
  const { width, depth, layers, bottom } = probeLayout(extent)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  if (image.naturalWidth !== width * 9) throw new Error('Light volume dimensions do not match the level')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  ctx.drawImage(image, 0, 0)

  const grid = new LightProbeGridWebGL(width, layers, depth)
  grid.position.set(width / 2, layers / 2 + bottom, depth / 2)
  grid.updateBoundingBox()
  grid.texture = probeVolume(ctx.getImageData(0, 0, canvas.width, canvas.height).data, extent)
  return grid
}

// Data may end below the top. Its last layer then continues upwards.
export function probeVolume(data: Uint8ClampedArray, extent = square) {
  const { width, depth, layers, bottom } = probeLayout(extent)
  const stored = data.length / (width * depth * 9 * 4)
  if (!Number.isInteger(stored) || stored < 1 || stored > layers) throw new Error('Incorrect probe data length')

  // Three packs each set of 27 values into seven RGBA volumes. Duplicate the
  // end slices so hardware interpolation never blends different coefficients.
  const volume = new Uint16Array(width * layers * probeDepth(extent) * 4)
  const base = Uint16Array.from({ length: 256 }, (_, i) => DataUtils.toHalfFloat(i / baseScale))
  const signed = Uint16Array.from({ length: 256 }, (_, i) => DataUtils.toHalfFloat((i - 128) / signedScale))
  for (let c = 0; c < 27; c++) {
    const lut = c < 3 ? base : signed
    const slice = Math.floor(c / 4) * (depth + 2)
    for (let z = -1; z <= depth; z++) {
      const row = Math.min(depth - 1, Math.max(z, 0))
      for (let y = 0; y < layers; y++) {
        const src = ((Math.min(y, stored - 1) * depth + row) * 9 + Math.floor(c / 3)) * width * 4 + c % 3
        const dst = ((slice + z + 1) * layers + y) * width * 4 + c % 4
        for (let x = 0; x < width * 4; x += 4) volume[dst + x] = lut[data[src + x]!]!
      }
    }
  }
  const texture = new Data3DTexture(volume, width, layers, probeDepth(extent))
  texture.userData.bottom = bottom
  texture.type = HalfFloatType
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

// A puff has no surface normal. Sample just the isotropic SH term from
// the first padded slab, with the same half-cell centres as the GPU.
export function ambientAt(probes: Data3DTexture | undefined, point: Point, out: Color) {
  if (!probes) return out.setRGB(.39, .38, .37)
  const { data, width, height, depth } = probes.image
  if (!data) throw new Error('Missing probe samples')
  const x = Math.min(width - 1, Math.max(0, point.x - .5))
  const y = Math.min(height - 1, Math.max(0, point.y - probes.userData.bottom - .5))
  const z = Math.min(depth / 7 - 3, Math.max(0, point.z - .5))
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z)
  out.setRGB(.16, .16, .16)
  for (let i = 0; i < 8; i++) {
    const u = x0 + (i & 1), v = y0 + (i >> 1 & 1), w = z0 + (i >> 2)
    const weight = (1 - Math.abs(x - u)) * (1 - Math.abs(y - v)) * (1 - Math.abs(z - w))
    if (!weight) continue
    const at = 4 * (((w + 1) * height + v) * width + u)
    out.r += .282095 * weight * DataUtils.fromHalfFloat(data[at]!)
    out.g += .282095 * weight * DataUtils.fromHalfFloat(data[at + 1]!)
    out.b += .282095 * weight * DataUtils.fromHalfFloat(data[at + 2]!)
  }
  return out
}
