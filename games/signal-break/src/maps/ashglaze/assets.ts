import type { WebGLRenderer } from 'three'
import type { Bakes } from '../bakes.ts'
import { createSkins } from '../finishes.ts'
import { loadSurfaces, type Surfaces as Loaded } from '../surfaces.ts'
import { finishes as table, finishNames, type Finish } from './finishes.ts'

const urls = import.meta.glob<string>('../../../assets/maps/ashglaze/*.avif', { eager: true, query: '?url', import: 'default' })

function url(name: string) {
  const found = urls[`../../../assets/maps/ashglaze/${name}`]
  if (!found) throw new Error(`Missing Ashglaze asset: ${name}`)
  return found
}

export type Surfaces = Loaded<Finish>

export function load(renderer?: WebGLRenderer): Promise<Surfaces> {
  return loadSurfaces({ finishes: finishNames, sky: 'evening.avif', url }, renderer)
}

export function finishes(surfaces: Surfaces, bakes?: Pick<Bakes, 'light'>) {
  return createSkins(table, surfaces.coatings, surfaces.weather, surfaces, bakes?.light)
}
