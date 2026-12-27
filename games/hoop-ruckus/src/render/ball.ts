import { CanvasTexture, Mesh, SphereGeometry, SRGBColorSpace, Vector3 } from 'three'

import { ballRadius } from '../simulation/ball.ts'
import { Surface } from './surface.ts'

// Paints the panels by direction: alternating orange and cream wedges with dark
// seams, so the spin is easy to read from across the court.
function panels() {
  const width = 1024
  const height = 512
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(width, height)
  const way = new Vector3()

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      way.setFromSphericalCoords(1, (y + 0.5) / height * Math.PI, (x + 0.5) / width * Math.PI * 2)

      // Two great circles and a pair of curved seams.
      const curve = Math.abs(way.x) - 0.52 - 0.3 * way.y * way.y
      const seam = Math.min(Math.abs(way.y), Math.abs(way.z), Math.abs(curve) * 0.85)
      const cream = curve > 0 && way.z > 0 === way.y > 0
      const grain = ((x * 7 ^ y * 13) % 11) / 11 * 14
      const [r, g, b] = seam < 0.022 ? [44, 26, 30] : cream ? [255, 236, 200] : [242, 112, 38]

      const at = (y * width + x) * 4
      image.data[at] = r - grain
      image.data[at + 1] = g - grain
      image.data[at + 2] = b - grain
      image.data[at + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)

  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function buildBall() {
  const mesh = new Mesh(new SphereGeometry(ballRadius, 32, 22), new Surface({ map: panels(), roughness: 0.58 }))
  mesh.castShadow = true
  return mesh
}
