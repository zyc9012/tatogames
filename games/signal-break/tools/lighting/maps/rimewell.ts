import { lightRange } from '../../../src/maps/bakes.ts'
import { daylight } from '../../../src/maps/daylight.ts'
import { glowStrength } from '../../../src/maps/finishes.ts'
import { finishes, load } from '../../../src/maps/rimewell/assets.ts'
import { loadLighting } from '../../../src/maps/rimewell/bakes.ts'
import { solids } from '../../../src/maps/rimewell/layout.ts'
import { extent } from '../../../src/maps/rimewell/level.ts'
import { hour } from '../../../src/maps/rimewell/lighting.ts'
import { probes } from '../../../src/maps/rimewell/probes.ts'
import { rimewell, works } from '../../../src/maps/rimewell/scene.ts'
import type { Subject } from '../subject.ts'

export const subject: Subject = {
  extent, solids, sunlight: hour.sunlight, probes, lightRange, glow: glowStrength, sky: 2.2, pale: .42, fill: [.78, .78, .80],
  sun: hour.sun,
  async town() {
    const surfaces = await load()
    return { ...works(finishes(surfaces), surfaces.pieces), panorama: 'assets/maps/rimewell/dawn.avif' }
  },
  async stage(world, renderer) {
    const [surfaces, bakes] = await Promise.all([load(), loadLighting()])
    return {
      light: daylight(world, renderer, hour, surfaces, bakes, extent),
      scenery: rimewell(finishes(surfaces, bakes), surfaces.pieces, surfaces, bakes.shades),
    }
  },
}
