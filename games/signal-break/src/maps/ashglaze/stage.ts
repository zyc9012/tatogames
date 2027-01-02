import type { WebGLRenderer } from 'three'
import { localReflections } from '../../render/reflections.ts'
import { daylight } from '../daylight.ts'
import type { Stage } from '../stage.ts'
import { finishes, load as loadSurfaces } from './assets.ts'
import { loadLighting, loadReflections } from './bakes.ts'
import { hour } from './lighting.ts'
import { mx, mz } from './plan.ts'
import { probes } from './probes.ts'
import { ashglaze } from './scene.ts'

export async function load(renderer: WebGLRenderer): Promise<Stage> {
  const [surfaces, bakes, reflections] = await Promise.all([loadSurfaces(renderer), loadLighting(), loadReflections()])
  const skins = finishes(surfaces, bakes)
  return {
    materials: surfaces, sky: surfaces.sky,
    light: world => daylight(world, renderer, hour, surfaces, bakes),
    build: () => ashglaze(skins, surfaces.pieces, surfaces, bakes.shades),
    mirror: (world, held, camera) => localReflections(world, held, camera, reflections, probes),
    frame(camera) {
      camera.position.set(mx(449), 4.05, mz(258))
      camera.lookAt(mx(419), 5.7, mz(140))
      camera.fov = 58
    },
  }
}

