import { finishes, load } from '../../../src/maps/ashglaze/assets.ts'
import { loadLighting } from '../../../src/maps/ashglaze/bakes.ts'
import { solids } from '../../../src/maps/ashglaze/layout.ts'
import { hour } from '../../../src/maps/ashglaze/lighting.ts'
import { probes } from '../../../src/maps/ashglaze/probes.ts'
import { ashglaze, town } from '../../../src/maps/ashglaze/scene.ts'
import { lightRange } from '../../../src/maps/bakes.ts'
import { daylight } from '../../../src/maps/daylight.ts'
import { glowStrength } from '../../../src/maps/finishes.ts'
import type { Subject } from '../subject.ts'

export const subject: Subject = {
  solids, sunlight: hour.sunlight, probes, lightRange, glow: glowStrength, sky: 2.4, fill: [1.03, .975, .985], sun: hour.sun,
  async town() {
    const surfaces = await load()
    return { ...town(finishes(surfaces), surfaces.pieces), panorama: 'assets/maps/ashglaze/evening.avif' }
  },
  async stage(world, renderer) {
    const [surfaces, bakes] = await Promise.all([load(), loadLighting()])
    return {
      light: daylight(world, renderer, hour, surfaces, bakes),
      scenery: ashglaze(finishes(surfaces, bakes), surfaces.pieces, surfaces, bakes.shades),
    }
  },
}
