import { Group } from 'three'

import { halfLength, halfWidth } from '../../simulation/court.ts'
import { boardCount } from '../../simulation/hoops.ts'
import { Random } from '../../simulation/random.ts'
import { buildLadder, buildRing, type BoardStyle } from '../boards.ts'
import { buildCrowd, row, type Seat } from '../crowd.ts'
import type { Stage } from '../stage.ts'
import { buildDeck } from './deck.ts'
import { buildPool, depth } from './pool.ts'
import type { Lido } from './rules.ts'
import { buildBay, buildSky, sunDirection } from './sky.ts'
import { buildWater } from './water.ts'

const spray = [0x8fe9ee, 0xc9f8f6, 0x4fc3d0, 0xffffff]
const boards: BoardStyle = { face: 0xfff0d2, bracket: 0x17497a, rail: 0xd5e4e8, frames: [0xff6a4d, 0xffc93c, 0x2fb5b0] }

function seats() {
  const random = new Random(23)
  // Along the far edge, leaving gaps for the ladders, then on low benches behind.
  const list: Seat[] = [
    ...row(random, -halfLength + 0.5, halfLength - 0.3, depth + 0.11, -halfWidth - 0.13, x => Math.abs(Math.abs(x) - 7.2) < 0.55, [0.44, 0.72]),
    ...row(random, -10.4, 10.6, depth + 0.46, -halfWidth - 1.55, x => Math.abs(x - 0.8) < 1, [0.6, 1.15]),
  ]
  // Around the far corners, clear of the hoops.
  for (const end of [-1, 1]) {
    for (let z = -halfWidth + 0.5; z < -2.4; z += random.between(0.5, 0.75)) {
      list.push({ x: end * (halfLength + 0.13), y: depth + 0.11, z, yaw: -end * Math.PI / 2 + random.between(-0.2, 0.2) })
    }
  }
  return list
}

// The Lido: a drained seaside pool turned into a street court, at sunset.
export function build(): Stage {
  const group = new Group()
  const sky = buildSky()
  const crowd = buildCrowd(seats())
  const water = buildWater()
  const rings = Array.from({ length: boardCount * 2 }, () => buildRing())
  group.add(sky, buildBay(), buildPool(), buildDeck(), crowd.mesh, water.group, buildLadder(1, boards), buildLadder(-1, boards), ...rings.map(ring => ring.group))

  return {
    group, sky, crowd, rings,
    light: {
      sun: { color: 0xffdcaa, intensity: 3.3, direction: sunDirection },
      ambient: [0xffe9d2, 0x5fb3b8, 0.75], fog: [0xf2b79a, 45, 190], environment: 0.62, exposure: 1.02,
    },

    // Keeps the drain bubbling or spouting, and the open inlets running.
    update(match, clock, dt, { particles }) {
      const lido = match ? match.venue as Lido : null
      water.update(lido, clock, dt)
      if (!lido || dt === 0) return

      if (lido.drain === 'gurgling') {
        particles.burst({ x: 0, y: 0.08, z: 0 }, 1, spray, { size: 0.06, up: 1.6, out: 0.8, life: 0.45, weight: 6 })
      } else if (lido.drain === 'erupting') {
        particles.burst({ x: 0, y: 4.2, z: 0 }, 2, spray, { size: 0.09, up: 1.8, out: 2.4, life: 0.9, weight: 11 })
      }
      for (const { x, left } of lido.floods) {
        if (left > 0) particles.burst({ x, y: 0.42, z: -5.7 }, 1, spray, { size: 0.06, up: 0.5, out: 1, life: 0.45, weight: 9 })
      }
    },

    react(cue, _match, { particles, waves, shake, cheer }) {
      if (cue.type === 'geyser') {
        waves.add(0, 0, 2.2, 0xc9f8f6, 0.6)
        particles.burst({ x: 0, y: 0.2, z: 0 }, 40, spray, { size: 0.09, up: 10, out: 1.3, life: 1, weight: 12 })
        shake(0.12)
        cheer(0.6)
      } else if (cue.type === 'slip') {
        particles.burst({ x: cue.x, y: 0.06, z: cue.z }, 22, spray, { size: 0.075, up: 2.6, out: 2.8, life: 0.6 })
        waves.add(cue.x, cue.z, 1.1, 0xc9f8f6)
      } else if (cue.type === 'tip') {
        // A jet from the drain throws up every tip-off.
        particles.burst({ x: 0, y: 0.1, z: 0 }, 46, spray, { size: 0.075, up: 8.5, out: 0.9, life: 0.95, weight: 12 })
        waves.add(0, 0, 1.5, 0xc9f8f6)
      }
    },
  }
}
