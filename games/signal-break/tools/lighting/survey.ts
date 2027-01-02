import { Color, Mesh, MeshStandardMaterial, Vector2, Vector3, type Texture } from 'three'
import { atlasWidth } from '../../src/maps/fabric.ts'
import { square } from '../../src/maps/extent.ts'
import { footprint, topAt } from '../../src/maps/geometry.ts'
import type { MapId } from '../../src/maps/index.ts'
import { probeLayout } from '../../src/render/ambient.ts'
import { openRange, slopeRange } from '../../src/render/baked.ts'
import type { Subject } from './subject.ts'

const opacity: Record<string, number> = { leaves: .34, autumn: .34, cloth: .55, canopy: .3 }

function albedo(size: number) {
  const maps = new Map<Texture, Uint8ClampedArray>()
  const means = new Map<Texture, Color>()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pixel = new Color()
  const read = (data: Uint8ClampedArray, at: number) =>
    pixel.setRGB(data[at]! / 255, data[at + 1]! / 255, data[at + 2]! / 255).convertSRGBToLinear()
  const pixels = (map: Texture) => {
    let data = maps.get(map)
    if (!data) {
      const image = map.image
      if (!(image instanceof HTMLImageElement || image instanceof ImageBitmap || image instanceof HTMLCanvasElement)) {
        throw new Error(`Cannot sample ${map.name} in the survey`)
      }
      ctx.clearRect(0, 0, size, size)
      ctx.drawImage(image, 0, 0, size, size)
      data = ctx.getImageData(0, 0, size, size).data
      maps.set(map, data)
      map.updateMatrix()
    }
    return data
  }

  return {
    // The colour at one place of a picture that covers its surface once.
    at(map: Texture, uv: Vector2) {
      const data = pixels(map)
      map.transformUv(uv)
      return read(data, 4 * (size * Math.min(size - 1, Math.floor(uv.y * size)) + Math.min(size - 1, Math.floor(uv.x * size))))
    },
    // The average of one that repeats over it.
    mean(map: Texture) {
      let mean = means.get(map)
      if (!mean) {
        const data = pixels(map)
        means.set(map, mean = new Color(0, 0, 0))
        for (let i = 0; i < data.length; i += 4) mean.add(read(data, i))
        mean.multiplyScalar(4 / data.length)
      }
      return mean
    },
  }
}

export function download(name: string, data: BlobPart[]) {
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(new Blob(data))
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(anchor.href)
}

// Export a town whose whole indirect light is path traced. The binary holds,
// in order: triangles with their colours, the charts of the light map, the
// position and normal of every vertex that needs a shade, and the triangles
// between those.
export async function survey(map: MapId) {
  const { subject }: { subject: Subject } = await import(`./maps/${map}.ts`)
  const { solids, sunlight, glow } = subject
  const { fabric, lamps, panorama } = await subject.town()
  const height = fabric.pack()
  const signature = fabric.signature(sunlight, lamps)
  const charts = new Float32Array(fabric.charts.length * 16)
  fabric.charts.forEach(({ x, y, w, h, corners }, i) => {
    charts.set([x, y, w, h], 16 * i)
    corners.forEach((p, j) => p.toArray(charts, 16 * i + 4 + 3 * j))
  })
  const receivers = fabric.receivers()
  const vertices = receivers.reduce((n, r) => n + r.position.length / 3, 0)

  const sample = albedo(512)
  const { group } = fabric.finish()
  const triangles: Float32Array<ArrayBuffer>[] = []
  const color = new Color()
  const rgb = new Color()
  const uv = new Vector2()
  const p = new Vector3()
  let count = 0
  group.traverse(mesh => {
    if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return
    const material = mesh.material
    // Lamps are separate lights, and paint lies flush with the ground.
    if (material.name === 'bulb' || material.name === 'paint') return
    const { index } = mesh.geometry
    const position = mesh.geometry.getAttribute('position')
    const tint = mesh.geometry.getAttribute('color')
    const map = mesh.geometry.getAttribute('uv')
    const surface = mesh.geometry.getAttribute('surface')
    const colours: readonly Texture[] | undefined = material.userData.colours
    const sheet = mesh.geometry.hasAttribute('uv2')
    if (!index) throw new Error('Expected an indexed mesh')
    const data = new Float32Array(index.count / 3 * 16)
    for (let j = 0; j < index.count; j += 3) {
      const at = j / 3 * 16
      rgb.setRGB(0, 0, 0)
      uv.set(0, 0)
      for (let k = 0; k < 3; k++) {
        const id = index.getX(j + k)
        p.fromBufferAttribute(position, id).toArray(data, at + 3 * k)
        rgb.add(color.fromBufferAttribute(tint, id))
        uv.x += map.getX(id) / 3
        uv.y += map.getY(id) / 3
      }
      rgb.multiplyScalar(1 / 3)
      const coat = colours?.[Math.round(255 * (sheet ? surface.getW(index.getX(j)) : surface.getZ(index.getX(j))))]
      if (coat) rgb.multiply(sample.mean(coat))
      else if (material.map) rgb.multiply(sample.at(material.map, uv))
      rgb.multiply(material.color)
      const lit = material.name === 'glow'
      rgb.toArray(data, at + 9)
      if (lit) {
        data.fill(.05, at + 9, at + 12)
        rgb.multiplyScalar(.72 * glow).toArray(data, at + 12)
      }
      // The share of light that each surface stops: foliage has gaps, and thin
      // cloth and paper glow.
      data[at + 15] = opacity[material.name] ?? 1
    }
    triangles.push(data)
    count += index.count / 3
  })

  download('scene.bin', [...triangles, charts, ...receivers.flatMap(r => [r.position, r.normal]), ...receivers.map(r => r.index)])
  return {
    signature, triangles: count, charts: fabric.charts.length, vertices,
    receivers: receivers.map(r => r.position.length / 3), faces: receivers.map(r => r.index.length / 3),
    atlas: [atlasWidth, height], lightRange: subject.lightRange, sky: subject.sky, pale: subject.pale, fill: subject.fill, slopeRange,
    openRange,
    probeLayout: probeLayout(subject.extent ?? square), panorama,
    sun: new Vector3().copy(sunlight).normalize().toArray(),
    sunshine: new Color(subject.sun.color).multiplyScalar(subject.sun.strength).toArray(),
    lamps: lamps.map(({ at, radius, color: c, facing }) => ({ at: at.toArray(), radius, color: [...c], facing: facing?.toArray() })),
    // What only keeps bodies out hides no light.
    blocks: solids.filter(s => !s.open).map(s => ({
      ...s, outline: footprint(s).map(([x, z]) => [x, topAt(s, x, z), z]),
    })),
  }
}
