import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three'

import { grain } from '../render/buffers.ts'

export interface SkyStyle {
  // Colors from straight up, down to the horizon, and below it.
  zenith: number
  upper: number
  lower: number
  horizon: number
  ground: number
  // Lit and shaded sides of the clouds, and how much of the sky they cover from 0 to 1.
  clouds?: readonly [lit: number, shaded: number, cover: number]
  // Bright spots, which also show up as reflections. A bigger `focus` is a smaller spot.
  lights?: readonly { at: Vector3; color: number; focus: number }[]
  stars?: boolean
}

const srgb = (color: number) => ({ value: new Color(color) })

// A sky painted by direction alone, so it can also light the scene.
export function buildSky({ zenith, upper, lower, horizon, ground, clouds = [0xffffff, 0xffffff, 0], lights = [], stars = false }: SkyStyle) {
  const spots = [0, 1, 2].map(i => lights[i])
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      zenith: srgb(zenith), upper: srgb(upper), lower: srgb(lower), horizon: srgb(horizon), ground: srgb(ground),
      lit: srgb(clouds[0]), shaded: srgb(clouds[1]), cover: { value: clouds[2] }, stars: { value: stars ? 1 : 0 },
      spotAt: { value: spots.map(spot => spot?.at.clone().normalize() ?? new Vector3(0, 1, 0)) },
      spotColor: { value: spots.map(spot => new Color(spot?.color ?? 0)) },
      spotFocus: { value: spots.map(spot => spot?.focus ?? 1) },
    },
    vertexShader: `
      varying vec3 vWay;
      void main() {
        vWay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vWay;
      uniform vec3 zenith; uniform vec3 upper; uniform vec3 lower; uniform vec3 horizon; uniform vec3 ground;
      uniform vec3 lit; uniform vec3 shaded; uniform float cover; uniform float stars;
      uniform vec3 spotAt[3]; uniform vec3 spotColor[3]; uniform float spotFocus[3];
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      ${grain}
      void main() {
        vec3 way = normalize(vWay);
        float up = way.y;
        vec3 color = mix(horizon, lower, smoothstep(-0.02, 0.14, up));
        color = mix(color, upper, smoothstep(0.1, 0.42, up));
        color = mix(color, zenith, smoothstep(0.35, 0.95, up));

        if (stars > 0.5) {
          vec2 grid = vec2(atan(way.x, -way.z) * 60.0, up * 90.0);
          float star = step(0.985, hash(floor(grid))) * smoothstep(0.35, 0.0, length(fract(grid) - 0.5));
          color += vec3(0.9, 0.92, 1.0) * star * smoothstep(0.05, 0.3, up);
        }
        if (cover > 0.0) {
          vec2 drift = way.xz / max(0.12, up + 0.16) * vec2(1.1, 2.4);
          float cloud = noise(drift) * 0.6 + noise(drift * 2.3 + 4.0) * 0.3 + noise(drift * 5.1) * 0.1;
          cloud = smoothstep(0.78 - cover * 0.5, 0.95 - cover * 0.4, cloud) * smoothstep(0.0, 0.14, up);
          color = mix(color, mix(shaded, lit, smoothstep(0.35, 0.9, cloud)), cloud * 0.85);
        }
        for (int i = 0; i < 3; i++) color += spotColor[i] * pow(max(0.0, dot(way, spotAt[i])), spotFocus[i]);
        color = mix(color, ground, smoothstep(0.0, -0.25, up));
        gl_FragColor = vec4(grain(color), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const sky = new Mesh(new SphereGeometry(150, 40, 24), material)
  sky.renderOrder = -1
  return sky
}
