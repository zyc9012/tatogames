import {
  DepthTexture, HalfFloatType, MathUtils, RGBFormat, UnsignedByteType, UnsignedInt101111Type, Vector3, WebGLRenderTarget,
  type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import type { Solid } from '../maps/geometry.ts'
import type { Grenade } from '../simulation/grenades.ts'
import type { Weapon } from './actors.ts'
import { fullscreen, highlights } from './bloom.ts'
import { hdrSamples, presets, type Quality } from './quality.ts'
import { smokeShader, smokeVolume } from './smoke.ts'
import type { Daylight } from './sun.ts'

// Three's 15-sample GTAO kernel traces five steps in each of three directions.
const steps = 5
const sampling = { radius: .67, thickness: .47, samples: 3 * steps, distanceExponent: 2.1 }
const firstStep = sampling.radius / steps ** sampling.distanceExponent

// Fast draws the world and hands together, without AO or bloom. Keep
// coverage on the geometry, not on the final full-screen triangle.
function fastOutput(gl: WebGL2RenderingContext, samples: number) {
  const packed: Int32Array | null = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES)
  const target = new WebGLRenderTarget(1, 1, {
    samples, resolveDepthBuffer: false,
    ...(packed?.includes(samples) ? { format: RGBFormat, type: UnsignedInt101111Type } : { type: HalfFloatType }),
  })
  const present = fullscreen({ image: { value: target.texture } }, `
    uniform sampler2D image;
    void main() {
      gl_FragColor = vec4(texelFetch(image, ivec2(gl_FragCoord.xy), 0).rgb, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`)
  return { target, present }
}

// Once the first step fits inside a depth texel's diagonal, taps can sample
// their own surface as a blocker. Project against full-resolution depth, not AO.
export function contactLimit(camera: PerspectiveCamera, depthHeight: number) {
  const focalPixels = .5 * depthHeight * camera.projectionMatrix.elements[5]
  return focalPixels * firstStep / Math.SQRT2
}

// Resolve only high-contrast subpixel edges, in linear light. A continuous
// gradient is already covered by MSAA. No previous frame or weapon is sampled.
const edgeResolve = `
  float brightness(vec3 c) {
    return sqrt(max(0.0, luminance(c)));
  }

  vec3 resolveEdge(vec2 uv, vec3 center) {
    vec3 left = textureOffset(image, uv, ivec2(-1, 0)).rgb;
    vec3 right = textureOffset(image, uv, ivec2(1, 0)).rgb;
    vec3 top = textureOffset(image, uv, ivec2(0, 1)).rgb;
    vec3 bottom = textureOffset(image, uv, ivec2(0, -1)).rgb;
    float l = brightness(left), r = brightness(right);
    float t = brightness(top), b = brightness(bottom);
    float m = brightness(center);
    float peak = max(m, max(max(l, r), max(t, b)));
    float contrast = peak - min(m, min(min(l, r), min(t, b)));
    float curved = abs(m - .25 * (l + r + t + b));
    float mixAmount = smoothstep(.08, .31, contrast / max(peak, .25))
                    * smoothstep(.04, .46, curved / max(.01, contrast));
    return mix(center, .25 * (left + right + top + bottom), mixAmount * .46);
  }
`

// Upsample the four closest AO texels using their distance to the visible
// surface. A foreground rail must not paint a dark smudge onto the sky.
const contactResolve = `
  uniform float contactLimit;

  float viewDepth(vec2 uv) {
    float depth = texture2D(sceneDepth, uv).r * 2.0 - 1.0;
    return 1.0 / (unproject[2].w * depth + unproject[3].w);
  }

  float contact(vec2 uv) {
    float depth = viewDepth(uv);
    if (depth >= contactLimit) return 1.0;

    vec2 size = vec2(textureSize(shade, 0));
    vec2 point = uv * size - .5;
    vec2 base = floor(point);
    float shadow = 0.0;
    float total = 0.0;
    for (int y = 0; y <= 1; ++y) {
      for (int x = 0; x <= 1; ++x) {
        vec2 tap = base + vec2(x, y);
        vec2 loc = (tap + .5) / size;
        vec2 weight = 1.0 - abs(tap - point);
        float offset = (viewDepth(loc) - depth) / (.026 + depth * .006);
        float w = weight.x * weight.y / (1.0 + offset * offset);
        shadow += (1.0 - texture2D(shade, loc).r) * w;
        total += w;
      }
    }
    float fade = smoothstep(.5 * contactLimit, contactLimit, depth);
    return 1.0 - .69 * (1.0 - fade) * shadow / max(total, .12);
  }
`

// Only march within the nearest raw-depth cascade. Actual shadows break
// the beam under fronds and awnings, and the visible surface ends the ray.
const shafts = `
  uniform sampler2D sunDepth;
  uniform mat4 sunProjection;
  uniform float forwardHaze;
  vec3 scatter(vec3 surface) {
    float distanceM = length(surface);
    vec3 ray = surface / distanceM;
    float alignment = dot(ray, toSun);
    if (alignment < .8) return vec3(0.0);
    float stepM = min(distanceM, 14.0) / 12.0;
    vec3 start = (sunProjection * eyeToWorld[3]).xyz;
    vec3 delta = mat3(sunProjection) * ray * stepM;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
    float lit = 0.0;
    for (int i = 0; i < 12; i++) {
      vec3 sampleAt = start + (float(i) + jitter) * delta;
      float depth = textureLod(sunDepth, sampleAt.xy, 0.0).r;
      lit += smoothstep(-.00012, .00012, depth - sampleAt.z);
    }
    float phase = smoothstep(.8, 1.0, alignment);
    return vec3(1.0,.84,.58) * sunWarmth * (.0035 * forwardHaze * phase * phase * lit * stepM);
  }
`

// The static probes cover whole rooms. Use the scene depth for the much
// shorter shadows at a shutter, ledge or moving foot. Never darken the optic.
export function contactShadows(gl: WebGL2RenderingContext, scene: Scene, camera: PerspectiveCamera,
  world: readonly Solid[], lighting: Daylight) {
  const samples = hdrSamples(gl)
  const hdr = samples > 0
  if (!hdr) console.warn('Multisampled HDR unavailable; using baked and directional shadows only.')
  const depthTexture = new DepthTexture(1, 1)
  const color = new WebGLRenderTarget(1, 1, {
    samples, type: hdr ? HalfFloatType : UnsignedByteType, depthTexture,
  })
  const ao = hdr ? new GTAOPass(scene, camera, 1, 1, { depthTexture }) : undefined
  if (ao) {
    ao.output = GTAOPass.OUTPUT.Off
    ao.updateGtaoMaterial(sampling)
    ao.updatePdMaterial({ samples: 8, radius: 3, depthPhi: .15 })
  }
  const smoke = smokeVolume(camera, depthTexture, world, lighting.sunlight, lighting.probes, lighting.warmth)
  const forward = new Vector3()
  const forwardHaze = { value: 0 }
  const sunDepth: { value: DepthTexture | null } = { value: null }
  const bloom = hdr ? highlights(color) : undefined
  const fast = hdr ? fastOutput(gl, samples) : undefined
  const useAO = { value: false }
  const veiled = { value: false }
  let primeDirect = false
  const limit = { value: 0 }
  const output = fullscreen({
    image: { value: color.texture }, shade: { value: ao?.gtaoMap ?? null }, useAO, veiled, contactLimit: limit, ...smoke.uniforms,
    sunDepth, forwardHaze, sunProjection: { value: lighting.nearSun.getMatrix(0) },
  }, `
    varying vec2 coord;
    uniform sampler2D image, shade;
    uniform bool useAO, veiled;
    ${smokeShader}
    ${shafts}
    ${edgeResolve}
    ${contactResolve}
    void main() {
      vec4 source = texture2D(image, coord);
      vec3 color = source.rgb;
      // Gas leaves in alpha how much of the surface behind it still shows.
      if (useAO) color = resolveEdge(coord, color) * (veiled ? mix(1.0, contact(coord), clamp(source.a, 0.0, 1.0)) : contact(coord));
      if (forwardHaze > 0.0 || shadowDensity > 0.0) {
        float depth = texture2D(sceneDepth, coord).r;
        vec4 view = unproject * vec4(coord * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        vec3 surface = mat3(eyeToWorld) * view.xyz / view.w;
        if (forwardHaze > 0.0) color += scatter(surface);
        if (shadowDensity > 0.0) color = smoke(color, surface);
      }
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`)

  return {
    hdr,
    prepare(renderer: WebGLRenderer, weapon: Weapon) {
      const target = renderer.getRenderTarget()
      try {
        // Smoke always needs a linear world. The non-HDR fallback also
        // needs the canvas variants before the first throw.
        renderer.setRenderTarget(color)
        renderer.compile(scene, camera)
        primeDirect = !useAO.value
        if (primeDirect) {
          renderer.setRenderTarget(fast?.target ?? target)
          if (!fast) renderer.compile(scene, camera)
          output.prepare(renderer)
        }
        renderer.compile(weapon.scene, weapon.camera)
        // Compilation starts the link, but Three defers uniform discovery
        // until each program's first draw. Resolve it while still in the menu.
        renderer.info.programs?.forEach(program => program.getUniforms())
      } finally {
        renderer.setRenderTarget(target)
      }
    },
    resize(width: number, height: number, quality: Quality) {
      const count = hdr && quality === 'high' ? 4 : samples
      if (color.samples !== count) {
        // Changing presets need not change dimensions on a small display.
        color.dispose()
        color.samples = count
      }
      const scale = presets[quality].contactScale
      useAO.value = hdr && scale > 0
      sunDepth.value = null
      forwardHaze.value = 0
      fast?.target.setSize(useAO.value ? 1 : width, useAO.value ? 1 : height)
      bloom?.resize(useAO.value ? width : 1, useAO.value ? height : 1)
      ao?.setSize(Math.max(1, Math.ceil(width * scale)), Math.max(1, Math.ceil(height * scale)))
    },
    release() {
      color.dispose()
      fast?.target.dispose()
      bloom?.release()
      ao?.gtaoRenderTarget.dispose()
      ao?.pdRenderTarget.dispose()
    },
    draw(renderer: WebGLRenderer, items: readonly Grenade[], time: number, reduced: boolean, gas: boolean, weapon?: Weapon) {
      veiled.value = gas
      // Keep an allocated target until expiry, but don't switch render paths
      // or pay for a full-screen composite when the smoke is out of view.
      const active = smoke.update(items, time, reduced)
      const direct = !useAO.value && smoke.uniforms.density.value === 0
      const target = fast?.target ?? null
      if (primeDirect && direct) {
        // Some drivers defer native pipeline creation until an actual draw.
        // Exercise the linear path once with the live menu camera, without
        // retaining a full-size smoke target between clouds.
        color.setSize(1, 1)
        renderer.setRenderTarget(color)
        renderer.clear()
        renderer.render(scene, camera)
        renderer.setRenderTarget(target)
        output.render(renderer)
      }
      primeDirect = false
      if (direct) {
        if (!active) color.setSize(1, 1)
        renderer.setRenderTarget(target)
        renderer.clear()
        renderer.render(scene, camera)
      } else {
        color.setSize(renderer.domElement.width, renderer.domElement.height)
        renderer.setRenderTarget(color)
        renderer.clear()
        renderer.render(scene, camera)
        // Off computes the filtered map without doing a second full-size copy.
        if (ao && bloom && useAO.value) {
          limit.value = contactLimit(camera, color.height)
          sunDepth.value = lighting.nearSun.map?.depthTexture ?? null
          const facing = -forward.setFromMatrixColumn(camera.matrixWorld, 2).dot(smoke.uniforms.toSun.value)
          forwardHaze.value = sunDepth.value ? MathUtils.smoothstep(facing, .65, .92) : 0
          ao.render(renderer, color, color, 0, false)
          renderer.setRenderTarget(bloom.world)
          output.render(renderer)
          bloom.draw(renderer, weapon)
          return
        }
        renderer.setRenderTarget(target)
        output.render(renderer)
      }

      if (weapon) {
        renderer.clearDepth()
        renderer.render(weapon.scene, weapon.camera)
      }
      if (fast) {
        renderer.setRenderTarget(null)
        fast.present.render(renderer)
      }
    },
  }
}
