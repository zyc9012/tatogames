import { BackSide, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, SphereGeometry } from 'three'

export function skyDome() {
  const geometry = new SphereGeometry(360, 36, 48)
  const vertices = geometry.getAttribute('position')
  const colors = []
  const horizon = new Color(0xc9f8ff)
  const high = new Color(0x168bfa)

  for (let i = 0; i < vertices.count; i++) {
    const t = Math.min(1, Math.max(0, vertices.getY(i) / 205))
    const tint = horizon.clone().lerp(high, 1 - (1 - t) ** 3)
    colors.push(tint.r, tint.g, tint.b)
  }

  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }))
}
