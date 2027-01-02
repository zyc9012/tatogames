import { DoubleSide, MeshStandardMaterial, SRGBColorSpace, TextureLoader, type Texture, type WebGLRenderer } from 'three'
import type { Bakes } from '../bakes.ts'
import { createSkins } from '../finishes.ts'
import { evenly, foliage, loadSurfaces, type Surfaces as Loaded } from '../surfaces.ts'
import { finishes as table, finishNames, type Finish, type Skins } from './finishes.ts'

const urls = import.meta.glob<string>('../../../assets/maps/emberhalt/*.avif', { eager: true, query: '?url', import: 'default' })

function url(name: string) {
  const found = urls[`../../../assets/maps/emberhalt/${name}`]
  if (!found) throw new Error(`Missing Emberhalt asset: ${name}`)
  return found
}

export type Surfaces = Loaded<Finish> & { autumn: Texture, shore: Texture }

export async function load(renderer?: WebGLRenderer): Promise<Surfaces> {
  const own = finishNames.filter(name => !('from' in table[name])), textures = new TextureLoader()
  const [surfaces, autumn, shore] = await Promise.all([
    loadSurfaces<Finish>({ finishes: own, sky: 'morning.avif', url }, renderer), textures.loadAsync(url('autumn.avif')),
    textures.loadAsync(url('shore.avif')),
  ])
  for (const map of [autumn, shore]) map.colorSpace = SRGBColorSpace
  autumn.anisotropy = 8
  return { ...surfaces, autumn, shore }
}

export function finishes(surfaces: Surfaces, bakes?: Pick<Bakes, 'light'>): Skins {
  const skins = createSkins<Finish>(table, surfaces.coatings, surfaces.weather, surfaces, bakes?.light)
  const pane = new MeshStandardMaterial({
    color: 0xdfe9e6, transparent: true, opacity: .3, roughness: .12, side: DoubleSide, depthWrite: false,
  })
  pane.name = 'canopy'
  const autumn = foliage('autumn', surfaces.autumn, surfaces.breeze)
  evenly(autumn.sheet)
  return { ...skins, foliage: autumn, canopy: { sheet: pane, trim: pane, tile: 1 } }
}
