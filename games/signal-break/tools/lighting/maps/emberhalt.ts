import { lightRange } from '../../../src/maps/bakes.ts'
import { daylight } from '../../../src/maps/daylight.ts'
import { glowStrength } from '../../../src/maps/finishes.ts'
import { finishes, load } from '../../../src/maps/emberhalt/assets.ts'
import { loadLighting } from '../../../src/maps/emberhalt/bakes.ts'
import { solids } from '../../../src/maps/emberhalt/layout.ts'
import { hour } from '../../../src/maps/emberhalt/lighting.ts'
import { probes } from '../../../src/maps/emberhalt/probes.ts'
import { emberhalt, station } from '../../../src/maps/emberhalt/scene.ts'
import type { Subject } from '../subject.ts'

export const subject: Subject = {
  solids, sunlight: hour.sunlight, probes, lightRange, glow: glowStrength, sky: 2.5, pale: .5,
  fill: [.85, .87, .88], sun: hour.sun,
  async town() {
    const surfaces = await load()
    return { ...station(finishes(surfaces), surfaces.pieces), panorama: 'assets/maps/emberhalt/morning.avif' }
  },
  async stage(world, renderer) {
    const [surfaces, bakes] = await Promise.all([load(), loadLighting()])
    return {
      light: daylight(world, renderer, hour, surfaces, bakes),
      scenery: emberhalt(finishes(surfaces, bakes), surfaces.pieces, surfaces, bakes.shades),
    }
  },
}
