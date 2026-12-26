import { CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'

import type { Hazards } from '../../simulation/hazards.ts'

// A puddle one metre across with an uneven edge, laid flat.
function puddle(seed: number) {
  const geometry = new CircleGeometry(1, 72)
  const position = geometry.getAttribute('position')
  for (let i = 1; i < position.count; i++) {
    const angle = Math.atan2(position.getY(i), position.getX(i))
    const edge = 1 + 0.06 * Math.sin(3 * angle + seed) + 0.035 * Math.sin(7 * angle + seed * 2.3)
    position.setXY(i, position.getX(i) * edge, position.getY(i) * edge)
  }
  return geometry.rotateX(-Math.PI / 2)
}

// The water that comes back into the pool: two spreading puddles and the drain's jet.
export function buildWater() {
  const group = new Group()

  const pools = [1, 4].map(seed => {
    const pool = new Group()
    const water = new Mesh(puddle(seed), new MeshStandardMaterial({
      color: 0x1f86b8, roughness: 0.06, transparent: true, opacity: 0.62, depthWrite: false,
    }))
    const ripple = new Mesh(puddle(seed), new MeshBasicMaterial({ color: 0xd9fbff, transparent: true, opacity: 0.2, depthWrite: false }))
    water.position.y = 0.012
    ripple.position.y = 0.016
    water.receiveShadow = true
    pool.add(water, ripple)
    pool.visible = false
    group.add(pool)
    return { pool, ripple }
  })

  const jet = new Group()
  const column = (top: number, bottom: number, color: number, opacity: number) => {
    const mesh = new Mesh(new CylinderGeometry(top, bottom, 1, 24, 1, true).translate(0, 0.5, 0), new MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, side: DoubleSide,
    }))
    jet.add(mesh)
    return mesh
  }
  const outer = column(0.62, 0.42, 0x7fe3f2, 0.42)
  const inner = column(0.3, 0.26, 0xf2ffff, 0.6)
  jet.visible = false
  group.add(jet)

  let height = 0
  return {
    group,
    // Without hazards, as on the main menu, the pool stays dry.
    update: (hazards: Hazards | null, clock: number, dt: number) => {
      pools.forEach(({ pool, ripple }, i) => {
        const flood = hazards?.floods[i]
        pool.visible = !!flood && flood.size > 0.05
        if (!flood || !pool.visible) return
        pool.position.set(flood.x, 0, flood.z)
        pool.scale.set(flood.size * 1.3, 1, flood.size)
        // One bright ring runs out from the inlet every couple of seconds.
        const wave = clock * 0.55 % 1
        ripple.scale.setScalar(0.25 + 0.7 * wave)
        ripple.material.opacity = 0.24 * (1 - wave)
      })

      const wanted = hazards?.drain === 'erupting' ? 4.6 : hazards?.drain === 'gurgling' ? 0.24 : 0
      height += (wanted - height) * (1 - Math.exp(-(wanted > height ? 16 : 7) * dt))
      jet.visible = height > 0.03
      outer.scale.set(1 + 0.08 * Math.sin(clock * 31), height * (1 + 0.03 * Math.sin(clock * 23)), 1 + 0.08 * Math.cos(clock * 27))
      inner.scale.set(1, height * 0.92, 1)
      inner.rotation.y = clock * 9
    },
  }
}
