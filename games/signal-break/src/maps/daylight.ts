import {
  FogExp2, HemisphereLight, Mesh, ShaderMaterial, SphereGeometry, Vector3, type Scene, type Texture, type WebGLRenderer,
} from 'three'
import { probeDepth, probeGrid } from '../render/ambient.ts'
import { sunShadows, type Daylight } from '../render/sun.ts'
import type { Bakes } from './bakes.ts'
import { square } from './extent.ts'
import type { Point } from './geometry.ts'

// The light of one hour. The sky image is graded to match. The baker takes its
// sun from here too, so bake again after changing it.
export interface Hour {
  // Towards the sun.
  sunlight: Point
  sun: { color: number, strength: number }
  fog: { color: number, density: number }
  // Linear colours of the mist away from the sun and below it, of the glow
  // around the sun and of its disc, as GLSL.
  mist: string
  sunnyMist: string
  veil: string
  disc: string
  // How much of the sky the mist hides at the horizon.
  haze: number
  // Light from above and below for a browser without the light probes.
  plain: readonly [sky: number, ground: number, strength: number]
}

// The sky along a ray: clouds from the panorama behind the mist, which fills
// the valley and glows on the side of the sun.
export const skyLight = ({ mist, sunnyMist, haze, veil }: Hour) => `
      vec3 skyLight(vec3 ray, vec3 clouds, vec3 toSun) {
        float d = length(ray - toSun);
        float glow = .5 / (1.0 + 26.0 * d * d) + 1.1 / (1.0 + 900.0 * d * d);
        float low = exp2(-13.0 * max(0.0, ray.y));
        float toward = pow(clamp(dot(ray, toSun), 0.0, 1.0), 4.0);
        vec3 sky = mix(1.2 * clouds, mix(${mist}, ${sunnyMist}, toward), ${haze.toFixed(2)} * low);
        return sky + ${veil} * glow * (1.0 - smoothstep(.2, .8, d));
      }`

// The panorama holds the clouds without the sun itself: baking the disc into
// the environment as well would light glossy surfaces twice.
export function skyDome(panorama: Texture, hour: Hour) {
  const dome = new Mesh(new SphereGeometry(250, 96, 48).scale(1, 1, -1), new ShaderMaterial({
    depthWrite: false,
    uniforms: { panorama: { value: panorama }, toSun: { value: new Vector3().copy(hour.sunlight).normalize() } },
    vertexShader: `
      varying vec3 ray;
      varying vec2 coord;
      void main() {
        ray = position;
        coord = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D panorama;
      uniform vec3 toSun;
      varying vec3 ray;
      varying vec2 coord;
      ${skyLight(hour)}
      void main() {
        vec3 direction = normalize(ray);
        float d = length(direction - toSun);
        float aa = max(.0001, .6 * fwidth(d));
        float disc = 1.0 - smoothstep(.00465 - aa, .00465 + aa, d);
        vec3 sky = skyLight(direction, texture2D(panorama, coord).rgb, toSun) + ${hour.disc} * 16.0 * disc;
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  dome.frustumCulled = false
  dome.renderOrder = -1
  dome.onBeforeRender = (_renderer, _scene, camera) => dome.matrixWorld.copyPosition(camera.matrixWorld)
  return dome
}

export function daylight(scene: Scene, renderer: WebGLRenderer, hour: Hour, { sky, panorama }: { sky: Texture, panorama: Texture },
  bakes?: Pick<Bakes, 'probes'>, extent = square): Daylight {
  const { sunlight } = hour
  scene.environment = sky
  scene.add(skyDome(panorama, hour))
  scene.fog = new FogExp2(hour.fog.color, hour.fog.density)
  renderer.shadowMap.enabled = true
  const shadows = sunShadows(scene, renderer.capabilities.maxTextureSize, sunlight, hour.sun, extent)

  // The probes already hold the whole sky, so the panorama only has to shine
  // on polished surfaces that no local reflection covers.
  const gl = renderer.getContext()
  if (bakes && 'MAX_3D_TEXTURE_SIZE' in gl && gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) >= probeDepth(extent)) {
    scene.environmentIntensity = .28
    const grid = probeGrid(extent, bakes.probes)
    scene.add(grid)
    return { ...shadows, sunlight, probes: grid.texture ?? undefined }
  }
  if (bakes) console.warn('Insufficient 3D texture depth for the light probes; using hemisphere lighting.')
  scene.environmentIntensity = .4
  scene.add(new HemisphereLight(...hour.plain))
  return { ...shadows, sunlight, probes: undefined }
}
