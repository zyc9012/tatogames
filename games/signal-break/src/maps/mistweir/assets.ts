import { SRGBColorSpace, TextureLoader, type Texture, type WebGLRenderer } from 'three'
import type { Bakes } from '../bakes.ts'
import { createSkins } from '../finishes.ts'
import { evenly, loadSurfaces, type Surfaces as Loaded } from '../surfaces.ts'
import { finishes as table, finishNames, type Finish } from './finishes.ts'

const urls = import.meta.glob<string>(['../../../assets/maps/mistweir/*.avif', '../../../assets/materials/oak*.avif'],
  { eager: true, query: '?url', import: 'default' })

function url(name: string) {
  const found = urls[`../../../assets/${name.startsWith('oak') ? 'materials' : 'maps/mistweir'}/${name}`]
  if (!found) throw new Error(`Missing Mistweir asset: ${name}`)
  return found
}

export type Surfaces = Loaded<Finish> & { firs: Texture }

export async function load(renderer?: WebGLRenderer): Promise<Surfaces> {
  const own = finishNames.filter(name => !('from' in table[name]))
  const [surfaces, firs] = await Promise.all([
    loadSurfaces<Finish>({ finishes: own, sky: 'afternoon.avif', url }, renderer), new TextureLoader().loadAsync(url('firs.avif')),
  ])
  firs.colorSpace = SRGBColorSpace
  firs.anisotropy = 4
  evenly(surfaces.leaf.sheet)
  return { ...surfaces, firs }
}

export function finishes(surfaces: Surfaces, bakes?: Pick<Bakes, 'light'>) {
  return createSkins<Finish>(table, surfaces.coatings, surfaces.weather, surfaces, bakes?.light)
}
