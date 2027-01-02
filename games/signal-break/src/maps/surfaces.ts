import {
  DoubleSide, MeshStandardMaterial, RepeatWrapping, RGFormat, SRGBColorSpace, type Texture, type WebGLRenderer,
} from 'three'
import { lightTrim, surfaceShader, sway } from '../render/baked.ts'
import { skyEnvironment, textureLoaders } from '../render/materials.ts'
import { loadModel } from '../render/models.ts'
import type { Skin } from './fabric.ts'
import type { Coatings } from './finishes.ts'
import { piecesOf } from './kit.ts'

// The files of one map: a picture and a relief for each finish, and its sky.
export interface Files<Name extends string> {
  finishes: readonly Name[]
  sky: string
  url(name: string): string
}

// Everything a map draws with. The offline baker assembles the real map too,
// without depending on its outputs.
export async function loadSurfaces<Name extends string>({ finishes, sky: view, url }: Files<Name>, renderer?: WebGLRenderer) {
  const { textures, packed } = textureLoaders(renderer)
  const [coatings, panorama, weather, leafage, colour, relief, surface, kit, brushed, weave, swell] = await Promise.all([
    Promise.all(finishes.map(async name =>
      [name, await Promise.all([textures.loadAsync(url(`${name}.avif`)), textures.loadAsync(url(`${name}-n.avif`))])] as const)),
    packed(url(view)),
    textures.loadAsync(new URL('../../assets/materials/weather.avif', import.meta.url).href),
    textures.loadAsync(new URL('../../assets/props/leaves.avif', import.meta.url).href),
    // The atlas was packed with its rows from the top, like glTF.
    packed(new URL('../../assets/props/kit.avif', import.meta.url).href, false),
    textures.loadAsync(new URL('../../assets/props/kit-n.avif', import.meta.url).href),
    textures.loadAsync(new URL('../../assets/props/kit-arm.avif', import.meta.url).href),
    loadModel(new URL('../../assets/props/kit.glb.gz', import.meta.url).href),
    textures.loadAsync(new URL('../../assets/materials/brushed.avif', import.meta.url).href),
    textures.loadAsync(new URL('../../assets/materials/weave.avif', import.meta.url).href),
    textures.loadAsync(new URL('../../assets/materials/swell.avif', import.meta.url).href),
  ])

  const sky = skyEnvironment(panorama)
  panorama.wrapS = RepeatWrapping
  for (const map of [leafage, brushed, weave]) map.colorSpace = SRGBColorSpace
  for (const map of [brushed, weave, swell]) map.wrapS = map.wrapT = RepeatWrapping
  for (const map of [panorama, leafage, colour, relief, surface, brushed, weave, swell]) map.anisotropy = 8
  for (const map of [relief, surface]) map.flipY = false
  relief.format = RGFormat
  const machining = brushed.clone()
  machining.repeat.set(6, 6)

  const props = new MeshStandardMaterial({
    map: colour, normalMap: relief, aoMap: surface, roughnessMap: surface, metalnessMap: surface, metalness: 1, vertexColors: true,
  })
  props.name = 'props'
  lightTrim(props)
  const prop: Skin = { sheet: props, trim: props, tile: 1 }
  const breeze = { value: 0 }
  const leaf = foliage('leaves', leafage, breeze)
  return {
    coatings: Object.fromEntries<Coatings<Name>[Name]>(coatings) as Coatings<Name>,
    panorama, sky, weather, prop, leaf, breeze, pieces: piecesOf(kit.scene), machining, weave, swell,
  }
}

export type Surfaces<Name extends string> = Awaited<ReturnType<typeof loadSurfaces<Name>>>

// Plants that carry the light of their whole crown keep it on both sides of a
// leaf. Only leaves lit by their own face turn dark from behind.
export function evenly(leaves: MeshStandardMaterial) {
  surfaceShader(leaves, 'evenly', source => source.replace('#include <normal_fragment_begin>', `
    #include <normal_fragment_begin>
    vec3 card = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    if (abs(dot(normal, card)) < .75) normal *= faceDirection;`))
}

// Cutouts of leaves that move in the wind.
export function foliage(name: string, map: Texture, breeze: { value: number }): Skin {
  const leaves = new MeshStandardMaterial({
    map, alphaTest: .4, alphaToCoverage: true, side: DoubleSide, roughness: .82, vertexColors: true,
  })
  leaves.name = name
  lightTrim(leaves)
  sway(leaves, breeze)
  return { sheet: leaves, trim: leaves, tile: 1 }
}
