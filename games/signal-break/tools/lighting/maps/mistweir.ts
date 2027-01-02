import { lightRange } from '../../../src/maps/bakes.ts'
import { daylight } from '../../../src/maps/daylight.ts'
import { glowStrength } from '../../../src/maps/finishes.ts'
import { finishes, load } from '../../../src/maps/mistweir/assets.ts'
import { loadLighting } from '../../../src/maps/mistweir/bakes.ts'
import { solids } from '../../../src/maps/mistweir/layout.ts'
import { hour } from '../../../src/maps/mistweir/lighting.ts'
import { probes } from '../../../src/maps/mistweir/probes.ts'
import { mistweir, station } from '../../../src/maps/mistweir/scene.ts'
import type { Subject } from '../subject.ts'

export const subject: Subject = {
  solids, sunlight: hour.sunlight, probes, lightRange, glow: glowStrength, sky: 2.5, fill: [.95, 1, 1.02], sun: hour.sun,
  async town() {
    const surfaces = await load()
    return { ...station(finishes(surfaces), surfaces.pieces), panorama: 'assets/maps/mistweir/afternoon.avif' }
  },
  async stage(world, renderer) {
    const [surfaces, bakes] = await Promise.all([load(), loadLighting()])
    return {
      light: daylight(world, renderer, hour, surfaces, bakes),
      scenery: mistweir(finishes(surfaces, bakes), surfaces.pieces, surfaces, bakes.shades),
    }
  },
}
