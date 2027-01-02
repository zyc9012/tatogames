import { ShaderChunk, type MeshStandardMaterial, type Texture } from 'three'

// Indirect light for broad static faces. The map holds irradiance at the flat
// face. The slope tells how it changes as a normal map tilts the surface along
// the face's two axes, so relief stays visible in the shade.
export interface BakedLight {
  map: Texture
  slope: Texture
  scale: number
}

export const slopeRange = 1.6

// Static details can be brighter than the coarse probes around them.
export const openRange = 3

// The fourth byte of the surface is free for a trim's own roughness.
const varyings = 'varying vec3 vSurface;\nvarying float vGloss;\n'

// These faces already contain all light from the sky, lamps and neighbours.
const directOnly = ShaderChunk.lights_fragment_begin
  .replace('#if NUM_LIGHT_PROBE_GRIDS > 0', '#if 0').replace('#if ( NUM_HEMI_LIGHTS > 0 )', '#if 0')

// Towers rise above the probes, and groves stand beyond them. They keep the
// light at the edge of the volume, as in the baker. Three gives them none.
const beyondProbes = ShaderChunk.lights_fragment_begin.replace('int probeGrid = - 1;', `
  vec3 offFace = .5 * probeWorldNormal;
  probeWorldPos = clamp(probeWorldPos + offFace, probesMin[0], probesMax[0]) - offFace;
  int probeGrid = - 1;`)

function extend(material: MeshStandardMaterial, key: string, edit: MeshStandardMaterial['onBeforeCompile']) {
  const compile = material.onBeforeCompile
  const previous = material.customProgramCacheKey()
  material.customProgramCacheKey = () => `${previous}/${key}`
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    edit.call(this, shader, renderer)
  }
}

// Metres above the ground and below the eaves arrive with the openness.
export function surfaceShader(material: MeshStandardMaterial, key: string, fragment: (source: string) => string,
  uniforms: Record<string, { value: unknown }> = {}) {
  extend(material, key, shader => {
    Object.assign(shader.uniforms, uniforms)
    if (!shader.vertexShader.includes('vSurface')) {
      shader.vertexShader = 'attribute vec4 surface;\n' + varyings + shader.vertexShader
        .replace('#include <uv_vertex>',
          `#include <uv_vertex>\nvSurface = vec3(${openRange.toFixed(1)}, 8.0, 8.0) * surface.xyz;\nvGloss = surface.w;`)
      shader.fragmentShader = varyings + shader.fragmentShader
    }
    shader.fragmentShader = fragment(shader.fragmentShader)
  })
}

export function lightSheet(material: MeshStandardMaterial, light: BakedLight) {
  material.lightMap = light.map
  material.lightMapIntensity = light.scale
  surfaceShader(material, 'sheet', source => 'uniform sampler2D slopeMap;\n' + source
    .replace('#include <lights_fragment_begin>', directOnly)
    .replace('#include <lights_fragment_end>', `
      #ifdef USE_NORMALMAP
      mat3 face = getTangentFrame(-vViewPosition, nonPerturbedNormal, vLightMapUv);
      vec3 lean = vec3(dot(normal, normalize(face[0])), dot(normal, normalize(face[1])), dot(normal, nonPerturbedNormal));
      vec2 slope = (texture2D(slopeMap, vLightMapUv).rg - .50196) * ${(2 * slopeRange).toFixed(1)};
      irradiance *= max(.2, lean.z + dot(slope, lean.xy));
      #endif
      iblIrradiance = vec3(0.0);
      #include <lights_fragment_end>
    `), { slopeMap: { value: light.slope } })
}

// Probes light everything finer. Openness keeps their light out of the gaps.
export function lightTrim(material: MeshStandardMaterial) {
  surfaceShader(material, 'trim', source => source
    .replace('#include <lights_fragment_begin>', beyondProbes)
    .replace('#include <lights_fragment_end>', `
      irradiance *= vSurface.x;
      iblIrradiance = vec3(0.0);
      radiance *= min(1.0, vSurface.x);
      #include <lights_fragment_end>
    `))
}

// Foliage and hanging cloth move with the wind. Their height above ground
// carries how far, from 0 to 1. Fixed shadows keep the pose at rest.
export function sway(material: MeshStandardMaterial, breeze: { value: number }) {
  extend(material, 'sway', shader => {
    shader.uniforms.breeze = breeze
    shader.vertexShader = 'uniform float breeze;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float gust = .6 + .4 * sin(.31 * breeze + .05 * position.x);
      float phase = .55 * position.x + .42 * position.z;
      transformed += surface.y * gust * vec3(
        .055 * sin(1.3 * breeze - phase) + .022 * sin(3.4 * breeze - 3.1 * phase),
        .018 * sin(2.1 * breeze - 1.7 * phase + position.y),
        .04 * cos(1.1 * breeze - phase) + .016 * sin(4.1 * breeze + 2.3 * phase));
    `)
  })
}
