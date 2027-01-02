import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { choices } from '../maps/choices.ts'

export function stencil(symbol: 'A' | 'B' | '1' | '2' | '3' | 'arrow', ring = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = c.strokeStyle = symbol === 'B' ? '#156797' : symbol === 'A' ? '#dc4c22' : '#fff9e3'
  c.lineWidth = 14
  if (ring) {
    c.beginPath()
    c.arc(256, 256, 237, 0, Math.PI * 2)
    c.stroke()
  }
  if (symbol === 'arrow') {
    c.fill(new Path2D('M36 216H306L218 123L274 67L463 256L274 445L218 389L306 296H36Z'))
  } else {
    c.font = `900 ${ring ? 355 : 504}px Arial, sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(symbol, 256, 279)
    c.clearRect(252, 0, 8, 512)
  }

  // Old paint flakes off in clusters of specks.
  const { between, next } = choices(symbol.charCodeAt(0), Number(ring))
  c.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 110; i++) {
    const [x, y, spread] = [between(0, 512), between(0, 512), between(6, 46)]
    for (let k = 0; k < 22; k++) {
      const turn = between(0, 2 * Math.PI)
      const far = spread * next()
      c.beginPath()
      c.arc(x + far * Math.cos(turn), y + far * Math.sin(turn), .5 + 2.1 * next() ** 2, 0, 2 * Math.PI)
      c.fill()
    }
  }

  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return new MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .95 })
}
