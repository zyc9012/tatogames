import {
  Box3, Data3DTexture, LinearFilter, Mesh, MeshStandardMaterial, Vector3, Vector4, type PerspectiveCamera, type Scene,
} from 'three'

// Each capture is a stack of octahedral maps, from polished to diffuse.
export const probeSize = 128
export const roughnessSteps = 5
export const radianceScale = 8
const feather = 1.2

export interface Probe {
  bounds: Box3
  eye: Vector3
  influence: number
}

// A slice of the index covers 128 m of ground. A wider map has more of them
// side by side, and one with a storey below this height has another row.
function pages(probes: readonly Probe[], below?: number) {
  const columns = Math.ceil((Math.max(...probes.map(p => p.bounds.max.x)) + feather) / probeSize)
  return { columns, count: columns * (below === undefined ? 1 : 2) }
}

// The first slices of the GPU texture index candidate boxes by square metre.
// Actual weights are continuous in world space, not per grid cell.
export function probeIndex(probes: readonly Probe[], below?: number) {
  const { columns, count } = pages(probes, below)
  const cells = new Uint8Array(count * probeSize * probeSize * 4)
  probes.forEach(({ bounds }, i) => {
    const { min, max } = bounds.clone().expandByScalar(feather)
    for (const storey of below === undefined ? [0] : [0, 1]) {
      // Rooms that only touch the slab between the storeys stay on their side.
      if (below !== undefined && (storey ? bounds.min.y > below - .3 : bounds.max.y < below + .3)) continue
      for (let z = Math.max(0, Math.floor(min.z)); z < max.z; z++) {
        for (let x = Math.max(0, Math.floor(min.x)); x < max.x; x++) {
          const page = Math.floor(x / probeSize) + storey * columns
          const start = 4 * (x % probeSize + (z + page * probeSize) * probeSize)
          const slot = cells.subarray(start, start + 4).indexOf(0)
          if (slot < 0) throw new Error(`Too many reflection probes near ${x}, ${z}`)
          cells[start + slot] = i + 1
        }
      }
    }
  })
  return cells
}

// Captures are stored one above the other. Canvases can only be 16384 pixels
// tall, so a map with many probes continues in further columns.
export function captureSheet(count: number) {
  const perColumn = 25
  const step = probeSize * roughnessSteps
  return {
    width: probeSize * Math.ceil(count / perColumn), height: step * Math.min(count, perColumn),
    at: (id: number) => ({ x: probeSize * Math.floor(id / perColumn), y: step * (id % perColumn) }),
  }
}

function environment(image: HTMLImageElement, probes: readonly Probe[], below?: number) {
  const { count } = pages(probes, below)
  const slices = count + probes.length * roughnessSteps
  const sheet = captureSheet(probes.length)
  if (image.naturalWidth !== sheet.width || image.naturalHeight !== sheet.height) {
    throw new Error('Reflection atlas dimensions do not match the probes')
  }
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0)
  const slice = probeSize * probeSize * 4
  const data = new Uint8Array(slice * slices)
  data.set(probeIndex(probes, below))
  probes.forEach((_, id) => {
    const { x, y } = sheet.at(id)
    data.set(ctx.getImageData(x, y, probeSize, probeSize * roughnessSteps).data, slice * (count + id * roughnessSteps))
  })
  const atlas = new Data3DTexture(data, probeSize, probeSize, slices)
  atlas.minFilter = atlas.magFilter = LinearFilter
  atlas.needsUpdate = true
  return atlas
}

const lighting = (count: number, { columns, count: index }: ReturnType<typeof pages>, below?: number) => `
  uniform highp sampler3D localMaps;
  uniform vec3 boxMin[${count}], boxMax[${count}];
  uniform vec4 probeEye[${count}];
  uniform mat4 playerView;
  uniform bool held;

  vec3 sampleRoom(int id, vec3 ray, float roughness) {
    vec3 q = ray / (abs(ray.x) + abs(ray.y) + abs(ray.z));
    if (q.z < 0.0) q.xy = (1.0 - abs(q.yx)) * (step(vec2(0.0), q.xy) * 2.0 - 1.0);
    vec2 uv = .5 + q.xy * (.5 - .5 / ${probeSize}.0);
    float layer = ${index}.5 + float(id * ${roughnessSteps}) + clamp(roughness, 0.0, 1.0) * ${roughnessSteps - 1}.0;
    vec3 value = textureLod(localMaps, vec3(uv, layer / ${index + count * roughnessSteps}.0), 0.0).rgb;
    return value * value * ${radianceScale}.0;
  }

  void roomLight(vec3 position, vec3 eye, vec3 normal, float roughness, inout vec3 specular, inout vec3 diffuse) {
    // One material can hold polished and matte finishes. Skip the latter.
    #ifdef MATTE
      if (roughness > MATTE) return;
    #endif
    mat3 rotation = held ? mat3(playerView) : transpose(mat3(viewMatrix));
    vec3 point = (held ? playerView[3].xyz : cameraPosition) + rotation * position;
    ivec2 cell = ivec2(floor(point.xz));
    if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, ivec2(${columns > 1 ? `${columns * probeSize}, ` : ''}${probeSize}))))
      return;
    ivec4 ids = ivec4(texelFetch(localMaps, ${index === 1 ? 'ivec3(cell, 0)'
      : `ivec3(cell.x % ${probeSize}, cell.y, cell.x / ${probeSize}${below === undefined ? '' : `
        + (point.y < ${below.toFixed(3)} ? ${columns} : 0)`})`
    }, 0) * 255.0 + .5);
    if (ids.x == 0) return;

    float r2 = roughness * roughness;
    vec3 ray = rotation * normalize(mix(reflect(-eye, normal), normal, r2 * r2));
    float weight = 0.0;
    vec3 reflection = vec3(0.0), fill = vec3(0.0);
    for (int i = 0; i < 4; ++i) {
      int id = ids[i] - 1;
      if (id < 0) break;
      vec3 lo = boxMin[id], hi = boxMax[id];
      vec3 gap = min(point - lo, hi - point);
      float blend = probeEye[id].w * smoothstep(-${feather}, .25, min(gap.x, gap.z)) * smoothstep(-.32, .0, gap.y);
      if (blend <= 0.0) continue;

      // Aim from the capture point at the ray's exit, not at infinity.
      vec3 start = clamp(point, lo + .01, hi - .01);
      vec3 face = mix(lo, hi, step(vec3(0.0), ray));
      vec3 t = abs(face - start) / max(abs(ray), vec3(.00001));
      vec3 hit = start + ray * min(t.x, min(t.y, t.z));
      vec3 direction = mix(normalize(hit - probeEye[id].xyz), ray, r2);
      reflection += blend * sampleRoom(id, direction, roughness);
      if (held) fill += blend * sampleRoom(id, rotation * normal, 1.0);
      weight += blend;
    }

    // Keep the broad studio fill on matte weapon coatings. Sharp edges
    // still catch the local strip lights as the player turns.
    float amount = held ? mix(.95, .38, smoothstep(.15, .5, roughness)) : .92;
    float scale = amount / max(1.0, weight);
    specular = specular * (1.0 - scale * weight) + reflection * scale * (held ? 1.55 : 1.0);
    if (held) {
      float ambient = .68 / max(1.0, weight);
      diffuse = diffuse * (1.0 - ambient * weight) + fill * ambient * 4.7;
    }
  }
`

export function localReflections(world: Scene, weapon: Scene, camera: PerspectiveCamera, image: HTMLImageElement,
  probes: readonly Probe[], below?: number) {
  const held = { value: false }
  // Pickups and held parts share materials, but only the latter live in the
  // player camera's coordinates. Reflected world views use their own matrix.
  world.onBeforeRender = () => { held.value = false }
  weapon.onBeforeRender = () => { held.value = true }
  const uniforms = {
    localMaps: { value: environment(image, probes, below) },
    boxMin: { value: probes.map(p => p.bounds.min) },
    boxMax: { value: probes.map(p => p.bounds.max) },
    probeEye: { value: probes.map(({ eye, influence }) => new Vector4(eye.x, eye.y, eye.z, influence)) },
    playerView: { value: camera.matrixWorld }, held,
  }
  const surfaces = new Set<MeshStandardMaterial>()
  for (const scene of [world, weapon]) {
    scene.traverse(o => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return
      const surface = o.material
      if (surface.transparent || surface.alphaTest || (!surface.roughnessMap && surface.roughness >= .8)) return
      surfaces.add(surface)
    })
  }
  for (const surface of surfaces) {
    const compile = surface.onBeforeCompile
    const key = surface.customProgramCacheKey()
    surface.customProgramCacheKey = () => `${key}/rooms`
    surface.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      Object.assign(shader.uniforms, uniforms)
      shader.fragmentShader = lighting(probes.length, pages(probes, below),
        below) + shader.fragmentShader.replace('#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        #ifdef USE_ENVMAP
          roomLight(geometryPosition, geometryViewDir, geometryNormal, material.roughness, radiance, iblIrradiance);
        #endif
      `)
    }
  }
}
