import {
  Color, Data3DTexture, Frustum, LinearFilter, Matrix4, RedFormat, RepeatWrapping, RGFormat, Sphere, Vector3, Vector4,
  type DepthTexture, type PerspectiveCamera,
} from 'three'
import type { Point, Solid } from '../maps/geometry.ts'
import { trace } from '../simulation/collision.ts'
import { teamSize } from '../simulation/fighter.ts'
import { supply, type Grenade } from '../simulation/grenades.ts'
import { extinction, smokeClouds, smokeHeight, smokeLift as lift, smokeRadius } from '../simulation/smoke.ts'
import { ambientAt } from './ambient.ts'

const shadowHeight = 1.5
const capacity = teamSize * 2 * supply.smoke
const maskSize = 16

function volume(side: number, format: typeof RedFormat | typeof RGFormat = RedFormat, layers = 1) {
  const data = new Uint8Array(side ** 3 * layers * (format === RGFormat ? 2 : 1))
  const texture = new Data3DTexture(data, side, side, side * layers)
  texture.format = format
  texture.minFilter = texture.magFilter = LinearFilter
  return { texture, data, side }
}

// Sample a small repeating noise volume in world space so the cloud stays
// anchored when strafing, even if the camera moves inside it.
function noise() {
  const { texture: field, data } = volume(32)
  let seed = 71
  for (let i = 0; i < data.length; i++) {
    seed = Math.imul(seed, 1664525) + 1013904223
    data[i] = seed >>> 24
  }
  field.wrapS = field.wrapT = field.wrapR = RepeatWrapping
  field.needsUpdate = true
  return field
}

// Scene depth hides the far side of a wall, not smoke leaking onto the
// player's side. Fill the eight-metre mask in slices as the cloud grows.
function clip(mask: ReturnType<typeof volume>, world: readonly Solid[], sunlight: Point, origin: Point, layer: number) {
  const local = world.filter(s => s.x0 < origin.x + 4 && s.x1 > origin.x - 4 &&
    s.z0 < origin.z + 4 && s.z1 > origin.z - 4 && s.bottom < origin.y + 4)
  // Include remote rooflines towards the sun that can shade a voxel even
  // though they don't touch the cloud itself.
  const blockers = world.filter(s => {
    const top = s.top + Math.max(0, s.dx * (s.x1 - s.x0)) + Math.max(0, s.dz * (s.z1 - s.z0))
    const rise = (top - origin.y + 4) / sunlight.y
    const x = rise * sunlight.x, z = rise * sunlight.z
    return rise > 0 && s.x1 > origin.x - 4 + Math.min(0, x) && s.z1 > origin.z - 4 + Math.min(0, z) &&
      s.x0 < origin.x + 4 + Math.max(0, x) && s.z0 < origin.z + 4 + Math.max(0, z)
  })
  const { data, side } = mask
  const offset = (i: number) => (i + .5) * 8 / side - 4
  const end = new Vector3()
  const point = new Vector3()
  function slice(z: number) {
    let index = (layer * side + z) * side * side * 2
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        end.set(offset(x), offset(y), offset(z))
        const hit = trace(local, origin, end, 0, 1)
        const open = !hit || hit.distance >= 1
        point.copy(origin).add(end)
        data[index++] = open ? 255 : 0
        data[index++] = open && !trace(blockers, point, sunlight) ? 255 : 0
      }
    }
  }

  let filled = 0
  return (reach: number) => {
    // Trilinear sampling reaches half a texel past the outermost ray.
    const count = Math.min(side / 2, Math.ceil(reach * side / 8 + .5))
    if (count <= filled) return
    for (; filled < count; filled++) {
      slice(side / 2 - filled - 1)
      slice(side / 2 + filled)
    }
    mask.texture.needsUpdate = true
  }
}

export function smokeVolume(camera: PerspectiveCamera, depth: DepthTexture, world: readonly Solid[], sunlight: Point,
  probes?: Data3DTexture, warmth = new Color(1, 1, 1)) {
  // Pack the masks along Z so simultaneous smokes need only one sampler.
  // Keep each slot stable even when the draw order reverses.
  const sources: { origin: Point, expand: ReturnType<typeof clip>, fill: Color }[] = []
  const mask = volume(maskSize, RGFormat, capacity)
  const frustum = new Frustum()
  const projection = new Matrix4()
  const bounds = new Sphere()
  const radii = new Vector3(smokeRadius, smokeHeight, smokeRadius)
  const eye = new Vector3()
  // Gas in the shade scatters some of the sunlight around it.
  const shade = new Color(1, 1, 1).lerp(warmth, .45)
  const uniforms = {
    field: { value: noise() }, mask: { value: mask.texture }, sceneDepth: { value: depth },
    eyeToWorld: { value: camera.matrixWorld }, unproject: { value: camera.projectionMatrixInverse },
    cloudRadii: { value: radii }, toSun: { value: new Vector3().copy(sunlight).normalize() }, sunWarmth: { value: warmth },
    clouds: { value: Array.from({ length: capacity }, () => new Vector4()) },
    layers: { value: Array.from({ length: capacity }, () => new Vector4()) },
    fills: { value: Array.from({ length: capacity }, () => new Color()) },
    cloudCount: { value: 0 }, density: { value: 0 }, shadowDensity: { value: 0 },
  }
  return {
    uniforms,
    // The return value tracks lifetime. Density controls this frame's draw.
    update(items: readonly Grenade[], time: number, reduced: boolean) {
      const clouds = smokeClouds(items, time)
      uniforms.cloudCount.value = uniforms.density.value = uniforms.shadowDensity.value = 0
      if (!clouds) {
        sources.length = 0
        return false
      }

      // Sort by range, not view depth: turning in place should not swap
      // overlapping clouds. This runs before Three updates the camera.
      camera.updateWorldMatrix(true, false)
      eye.setFromMatrixPosition(camera.matrixWorld)
      clouds.sort((a, b) => eye.distanceToSquared(b.origin) - eye.distanceToSquared(a.origin) ||
        a.origin.x - b.origin.x || a.origin.z - b.origin.z)
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).scale(radii)
      frustum.setFromProjectionMatrix(projection)
      for (const { age, growth, strength, centre, origin } of clouds) {
        if (!strength) continue
        const { x, y, z } = origin
        bounds.center.set(x, centre, z).divide(radii)
        bounds.radius = growth
        const visible = frustum.intersectsSphere(bounds)
        if (!visible) {
          // The projected footprint can reach past the edge of the cloud.
          bounds.center.set(x, centre, z).addScaledVector(sunlight, -lift * growth / sunlight.y).divide(radii)
          bounds.radius *= 1.5
          if (!frustum.intersectsSphere(bounds)) continue
        }

        let slot = sources.findIndex(source => source.origin === origin)
        if (slot < 0) {
          slot = sources.findIndex(source => !clouds.some(c => c.origin === source.origin))
          if (slot < 0) slot = sources.length
          if (slot >= capacity) throw new Error('Too many active smoke canisters')
          const fill = ambientAt(probes, { x, y: y + lift, z }, new Color()).multiply(shade)
          sources[slot] = { origin, expand: clip(mask, world, sunlight, origin, slot), fill }
        }
        const source = sources[slot]!
        const height = (lift + radii.y) * growth + shadowHeight
        source.expand(radii.z * growth + height * Math.abs(sunlight.z / sunlight.y))
        const index = uniforms.cloudCount.value++
        uniforms.clouds.value[index]!.set(x, centre, z, growth)
        uniforms.layers.value[index]!.set(visible ? strength : 0, strength, reduced ? 0 : age, slot)
        uniforms.fills.value[index]!.copy(source.fill)
        if (visible) uniforms.density.value = Math.max(uniforms.density.value, strength)
        uniforms.shadowDensity.value = Math.max(uniforms.shadowDensity.value, strength)
      }
      return true
    },
  }
}

// March only the visible chord of the ellipsoid. Stop at the scene depth
// and composite after decals and ambient occlusion, before drawing the hands.
export const smokeShader = `
  uniform highp sampler3D field, mask;
  uniform sampler2D sceneDepth;
  uniform mat4 unproject, eyeToWorld;
  uniform vec4 clouds[${capacity}], layers[${capacity}];
  uniform vec3 cloudRadii, toSun, sunWarmth, fills[${capacity}];
  uniform int cloudCount;
  uniform float shadowDensity;

  vec2 chord(vec3 p, vec3 dir, vec3 radii) {
    vec3 o = p / radii, d = dir / radii;
    float a = dot(d,d), b = dot(o,d);
    float disc = b*b - a * (dot(o,o) - 1.0);
    if (disc <= 0.0) return vec2(0.0);
    return max(vec2(0.0), (-b + vec2(-1.0, 1.0) * sqrt(disc)) / a);
  }

  vec2 accessAt(vec3 p, float growth, float slot) {
    vec3 uv = (p + vec3(0.0, ${lift} * growth, 0.0)) / 8.0 + .5;
    // Clamp to texel centres before filtering across atlas slices.
    uv.z = (slot + clamp(uv.z, ${.5 / maskSize}, ${1 - .5 / maskSize})) / ${capacity}.0;
    return textureLod(mask, uv, 0.0).rg;
  }

  vec3 flow(vec3 p, float drift) {
    return p * .032 + drift * vec3(.003, -.005, .002);
  }

  // Only the low frequencies survive integration along the light ray.
  float sunColumn(vec3 p, vec3 radii, float growth, vec4 layer) {
    vec2 range = chord(p, toSun, radii);
    float span = (range.y - range.x) / 3.0;
    if (span <= 0.0) return 0.0;
    float column = 0.0;
    for (int i = 0; i < 3; ++i) {
      vec3 at = p + toSun * (range.x + (float(i) + .5) * span);
      float n = textureLod(field, flow(at, layer.z), 0.0).r;
      float mass = smoothstep(.02, .64, .90 - length(at / radii) + (n - .5) * .5);
      column += mass * smoothstep(.48, .86, accessAt(at, growth, layer.w).r);
    }
    return column * span * layer.y;
  }

  vec3 smokeLayer(vec3 background, vec3 surface, vec3 normal, vec4 cloud, vec4 layer, vec3 cloudFill) {
    float density = layer.x, drift = layer.z;
    vec3 ray = normalize(surface);
    vec3 origin = eyeToWorld[3].xyz - cloud.xyz;
    vec3 radii = cloudRadii * cloud.w;

    // Start the shadow ray on the visible floor, ramp or crate. A slight
    // upward offset samples the open voxel rather than the solid below it.
    vec3 ground = origin + surface;
    float level = abs(ground.y + ${lift} * cloud.w);
    if (normal.y > .5 * length(normal) && level < ${shadowHeight} && dot(ground.xz,ground.xz) < 36.0) {
      float sun = accessAt(ground + vec3(0.0,.26,0.0), cloud.w, layer.w).g;
      sun *= 1.0 - smoothstep(.8, ${shadowHeight}, level);
      if (sun > 0.0) background *= 1.0 - .52 * sun * (1.0 - exp(-1.25 * sunColumn(ground, radii, cloud.w, layer)));
    }
    if (density <= 0.0) return background;

    vec2 range = chord(origin, ray, radii);
    float nearT = range.x;
    float farT = min(length(surface), range.y);
    if (farT <= nearT) return background;

    float stepSize = (farT - nearT) / 12.0;
    float clear = 1.0;
    vec3 result = vec3(0.0);
    float lit = 0.0;
    vec3 centre = vec3(0.0);
    for (int i = 0; i < 12; ++i) {
      vec3 p = origin + ray * (nearT + (float(i) + .5) * stepSize);
      vec3 q = flow(p, drift);
      float n = textureLod(field, q, 0.0).r * .58
              + textureLod(field, q * 2.5 + .41, 0.0).r * .28
              + textureLod(field, q * 6.0 - drift * .008, 0.0).r * .14;
      float mass = smoothstep(.02, .64, .90 - length(p / radii) + (n - .5) * .8);
      vec2 access = accessAt(p, cloud.w, layer.w);
      mass *= smoothstep(.48, .86, access.r);
      float alpha = 1.0 - exp(-${extinction} * density * mass * stepSize);
      float light = clamp(.57 + p.y * .15 + (n - .5) * .82 - mass * .26, .17, 1.0);
      result += clear * alpha * light * cloudFill * vec3(.76,.85,.96);
      float weight = clear * alpha * access.g;
      lit += weight;
      centre += p * weight;
      clear *= 1.0 - alpha;
      if (clear < .005) break;
    }
    // One three-tap march at the visible scattering centroid, not twelve
    // nested marches. Lighting never changes the extinction seen by players.
    if (lit > .001) {
      float forward = max(0.0, dot(ray, toSun));
      float light = exp(-1.65 * sunColumn(centre / lit, radii, cloud.w, layer));
      result += lit * light * (.34 + .4 * forward * forward) * vec3(1.0,.91,.77) * sunWarmth;
    }
    return result + background * clear;
  }

  vec3 smoke(vec3 background, vec3 surface) {
    vec3 normal = cross(dFdx(surface), dFdy(surface));
    for (int i = 0; i < cloudCount; ++i) {
      background = smokeLayer(background, surface, normal, clouds[i], layers[i], fills[i]);
    }
    return background;
  }`
