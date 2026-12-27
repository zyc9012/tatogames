import { MeshStandardMaterial, ShaderChunk, Vector2, type MeshStandardMaterialParameters, type Texture, type WebGLProgramParametersWithUniforms } from 'three'

import { grain } from './buffers.ts'

type Shader = WebGLProgramParametersWithUniforms

// What the passes before the main one found out about every pixel. All surfaces share these.
export const veiled = {
  veil: { value: null as Texture | null },
  // Texels of the veil per pixel being drawn, or zero while there is no veil for this picture.
  veilScale: { value: new Vector2() },
}

// What a polished floor shows, and one over the size of the picture, or zero without a mirror.
export const reflected = {
  mirror: { value: null as Texture | null },
  mirrorScale: { value: new Vector2() },
}

const read = `
  uniform sampler2D veil;
  uniform vec2 veilScale;

  // How open the surroundings are, and how much of the sun gets through. The veil is coarser
  // than the picture, so this only listens to texels at the same depth. Where none is, on
  // something as thin as a net, the sun comes back negative.
  vec2 unveil() {
    if (veilScale.x == 0.0) return vec2(1.0, -1.0);
    vec2 at = gl_FragCoord.xy * veilScale - 0.5;
    ivec2 corner = ivec2(floor(at));
    vec2 part = fract(at);
    ivec2 most = textureSize(veil, 0) - 1;
    vec2 sum = vec2(0.0), weight = vec2(1e-5);
    for (int i = 0; i < 4; i++) {
      ivec2 step = ivec2(i & 1, i >> 1);
      vec4 texel = texelFetch(veil, clamp(corner + step, ivec2(0), most), 0);
      vec2 near = mix(1.0 - part, part, vec2(step)) + 0.02;
      float gap = (texel.z - vViewPosition.z) / (0.012 * vViewPosition.z);
      float share = near.x * near.y / (1.0 + gap * gap * gap * gap);
      // The sun cannot be known for a side that faces away from it.
      vec2 counts = vec2(share, texel.y < 0.0 ? 0.0 : share);
      sum += texel.xy * counts;
      weight += counts;
    }
    return vec2(weight.x > 0.06 ? sum.x / weight.x : 1.0, weight.y > 0.03 ? sum.y / weight.y : -1.0);
  }

  // Light bounces between bright surfaces, so a pale corner stays paler than a dark one.
  vec3 bounce(float open, vec3 color) {
    vec3 a = 2.0404 * color - 0.3324, b = -4.7951 * color + 0.6417, c = 2.7552 * color + 0.6903;
    return max(vec3(open), ((open * a + b) * open + c) * open);
  }`

const shadow = 'getShadow( directionalShadowMap[ i ]'
const shine = 'RE_Direct( directLight'
const lights = `
  #ifdef OPAQUE
    vec2 seen = unveil();
  #else
    vec2 seen = vec2(1.0, -1.0);
  #endif
  ${ShaderChunk.lights_fragment_begin
    .replace(shadow, `seen.y >= 0.0 ? mix(1.0, seen.y, directionalLightShadow.shadowIntensity) : ${shadow}`)
    // Most of a court is out of reach of its lamps, or in the shade.
    .replaceAll(shine, `if (directLight.visible && directLight.color.r > 0.0) ${shine}`)}`

// Ambient light is what gets shut out. Direct light only gives way in the tightest corners.
const occlude = `
  #include <aomap_fragment>
  reflectedLight.indirectDiffuse *= bounce(seen.x, material.diffuseColor);
  #ifndef POLISHED
    reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), seen.x, material.roughness);
  #endif
  reflectedLight.directDiffuse *= mix(0.72, 1.0, smoothstep(0.0, 0.7, seen.x));`

// A lit material that takes its shade from the passes before it. `detail` can add to its shader.
export class Surface extends MeshStandardMaterial {
  private detail: ((shader: Shader) => void) | undefined

  constructor(parameters: MeshStandardMaterialParameters = {}, detail?: (shader: Shader) => void) {
    super(parameters)
    this.detail = detail
  }

  override onBeforeCompile(shader: Shader) {
    Object.assign(shader.uniforms, veiled)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${read}${grain}`)
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <aomap_fragment>', occlude)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = grain(gl_FragColor.rgb);')
    this.detail?.(shader)
  }

  override customProgramCacheKey() {
    return String(this.detail)
  }
}

// A floor that shows whatever stands on it. `shine` is how strongly.
export function polished(parameters: MeshStandardMaterialParameters, shine: number) {
  const floor = new Surface(parameters, shader => {
    Object.assign(shader.uniforms, reflected, { shine: { value: shine } })
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D mirror; uniform vec2 mirrorScale; uniform float shine;')
      .replace('#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        if (mirrorScale.x > 0.0) {
          // Bumps in the floor bend what it shows.
          vec2 at = gl_FragCoord.xy * mirrorScale + (normal - nonPerturbedNormal).xy * 0.08;
          radiance = textureLod(mirror, vec2(1.0 - at.x, at.y), 0.0).rgb * shine;
        }`)
  })
  floor.defines = { ...floor.defines, POLISHED: '' }
  return floor
}
