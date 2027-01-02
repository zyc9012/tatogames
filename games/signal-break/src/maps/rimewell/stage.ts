import type { WebGLRenderer } from 'three'
import { localReflections } from '../../render/reflections.ts'
import { daylight } from '../daylight.ts'
import type { Stage } from '../stage.ts'
import { finishes, load as loadSurfaces } from './assets.ts'
import { loadLighting, loadReflections } from './bakes.ts'
import { extent } from './level.ts'
import { hour } from './lighting.ts'
import { crust, mx, mz } from './plan.ts'
import { probes } from './probes.ts'
import { rimewell } from './scene.ts'

export async function load(renderer: WebGLRenderer): Promise<Stage> {
  const [surfaces, bakes, reflections] = await Promise.all([loadSurfaces(renderer), loadLighting(), loadReflections()])
  const skins = finishes(surfaces, bakes)
  return {
    materials: surfaces, sky: surfaces.sky,
    light: world => daylight(world, renderer, hour, surfaces, bakes, extent),
    build: () => rimewell(skins, surfaces.pieces, surfaces, bakes.shades),
    mirror: (world, held, camera) => localReflections(world, held, camera, reflections, probes, crust + .1),
    frame(camera) {
      camera.position.set(mx(362), 1.75, mz(534))
      camera.lookAt(mx(446), 4.4, mz(452))
      camera.fov = 62
    },
  }
}
