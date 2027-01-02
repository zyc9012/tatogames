import { ClampToEdgeWrapping, MeshStandardMaterial, type Texture, type WebGLRenderer } from 'three'
import { textureLoaders } from '../../render/materials.ts'
import type { Bakes } from '../bakes.ts'
import { createSkins } from '../finishes.ts'
import { loadSurfaces } from '../surfaces.ts'
import { borrowed, finishes as table, finishNames, type Finish, type Skins } from './finishes.ts'

const urls = import.meta.glob<string>(['../../../assets/maps/rimewell/*.avif',
  '../../../assets/maps/mistweir/{brick,cast,steel,rust,tin,plank}{,-n}.avif'], { eager: true, query: '?url', import: 'default' })

function url(name: string) {
  const found = urls[`../../../assets/maps/${borrowed.has(name.replace(/(-n)?\.avif$/, '')) ? 'mistweir' : 'rimewell'}/${name}`]
  if (!found) throw new Error(`Missing Rimewell asset: ${name}`)
  return found
}

export async function load(renderer?: WebGLRenderer) {
  const own = finishNames.filter(name => !('from' in table[name]))
  const [surfaces, peaks] = await Promise.all([
    loadSurfaces<Finish>({ finishes: own, sky: 'dawn.avif', url }, renderer), textureLoaders(renderer).packed(url('peaks.avif')),
  ])
  peaks.wrapS = peaks.wrapT = ClampToEdgeWrapping
  return { ...surfaces, peaks }
}
export type Surfaces = Awaited<ReturnType<typeof load>>

// No wall has a hole for its windows. Their panes show the part of the sky that
// lies behind them, a little dimmed by salt on the glass.
function pane(panorama: Texture) {
  const material = new MeshStandardMaterial({ roughness: .12, vertexColors: true })
  material.name = 'view'
  material.onBeforeCompile = shader => {
    shader.uniforms.panorama = { value: panorama }
    shader.vertexShader = 'varying vec2 corner;\n' + shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\ncorner = uv * 2.0 - 1.0;')
    shader.fragmentShader = 'uniform sampler2D panorama;\nvarying vec2 corner;\n'
      + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      vec3 ray = normalize(-vViewPosition * mat3(viewMatrix));
      vec2 at = vec2(atan(ray.z, ray.x) / 6.2831853 + .5, .5 + asin(clamp(ray.y, -1.0, 1.0)) / 3.1415927);
      // The join of the picture must not blur across its whole width.
      vec2 across = vec2(fwidth(fract(at.x + .5)), fwidth(at.y));
      vec3 sky = textureGrad(panorama, at, vec2(min(across.x, fwidth(at.x)), 0.0), vec2(0.0, across.y)).rgb;
      float dust = .5 * dot(corner, corner);
      totalEmissiveRadiance = sky * diffuseColor.rgb * (.92 - .3 * dust) + vec3(.012, .013, .015) * dust;
      diffuseColor.rgb = vec3(.02);
    `)
  }
  return { sheet: material, trim: material, tile: 1 }
}

export function finishes(surfaces: Surfaces, bakes?: Pick<Bakes, 'light'>): Skins {
  return { ...createSkins<Finish>(table, surfaces.coatings, surfaces.weather, surfaces, bakes?.light), view: pane(surfaces.panorama) }
}
