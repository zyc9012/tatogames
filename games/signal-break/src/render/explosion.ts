import {
  BufferGeometry, Color, CustomBlending, Group, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, ShaderMaterial, Vector2, Vector3, Vector4, ZeroFactor,
  type Camera, type Data3DTexture, type Texture,
} from 'three'
import type { Point, Solid } from '../maps/geometry.ts'
import { trace } from '../simulation/collision.ts'
import type { Detonation } from '../simulation/device.ts'
import type { Grenade } from '../simulation/grenades.ts'
import { ambientAt } from './ambient.ts'

// The gas comes from a simulated burst on the ground, seen from the side. Each
// picture is as wide as the gas was: half of that in metres. The pictures
// follow each other ever more slowly.
const halves = [
  .79, 1.05, 1.26, 1.42, 1.59, 1.77, 1.95, 2.17, 2.33, 2.46, 2.54, 2.59, 2.62, 2.65, 2.67, 2.7, 2.72, 2.75,
  2.78, 2.78, 2.8, 2.8, 2.82, 2.83, 2.83, 2.83, 2.83, 2.83, 2.83, 2.83, 2.83, 2.83, 2.83, 2.83, 2.83, 2.83,
]
const side = 6
const last = halves.length - 1
const lasting = 1.9
const pace = 1.6

// How many of each there are in one burst. Bits are drawn in this order.
const counts = { dust: 9, gas: 2, clod: 16, spark: 44 }
const kinds = { dust: 0, gas: 1, clod: 2, spark: 3 }
const pieces = Object.values(counts).reduce((sum, count) => sum + count, 0)
const capacity = 5

// The height of the middle of the gas, and how far it stands in front of what is right behind it.
const middle = .7
const nearest = 1.1
// Something that goes off higher above the ground has gas on all sides.
const grounded = .75

const sizes = { he: 1, flash: .75, detonated: 2.2 }
// How fast the air stops what flies, per second.
const drag = { dust: 7, clod: .9, spark: 7 }

const down = { x: 0, y: -1, z: 0 }
const up = { x: 0, y: 1, z: 0 }
const sunTint = new Color(0xffedd1).multiplyScalar(.52)

interface Burst {
  kind: keyof typeof sizes
  birth: number
  scale: number
  // Seconds of the burst for one of the pictures.
  slow: number
  mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
}

const vertexShader = `
  attribute vec3 way;
  attribute vec4 trait;
  uniform float age, scale, aloft, ground, blend, towards, pixel, dip;
  uniform vec2 halves;
  varying vec3 spot;
  varying vec4 look;

  // Thrown bits slow down in the air and stay where they land, or skip once.
  vec3 path(float t, float drag, float bounce) {
    vec3 p = way * (trait.w * .02 + (1.0 - exp(-drag * t)) / drag);
    p.y -= 4.9 * t * t;
    if (p.y < ground) p.y = ground + min(.5, bounce * (ground - p.y));
    return p;
  }

  void main() {
    float kind = trait.x, size = trait.y, life = age / trait.z, seed = trait.w;
    vec2 corner = position.xy;
    look = vec4(kind, life, seed, 1.0);
    spot = vec3(corner, 1.0);
    vec4 view;

    if (kind < .5) {
      // Dust that the blast sweeps along the ground.
      float s = size * (.35 + .95 * (1.0 - exp(-3.2 * age)));
      vec3 p = way * (1.0 - exp(-${drag.dust.toFixed(1)} * age)) / ${drag.dust.toFixed(1)};
      view = modelViewMatrix * vec4(p + vec3(0.0, .30 * s + .12 * age, 0.0), 1.0);
      float turn = seed * 6.28 + age * (fract(seed * 7.0) - .5);
      view.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * corner * s * scale;
      look.w = aloft > .5 ? 0.0 : 1.0;
    } else if (kind < 1.5) {
      // The gas is a card across the view. In the air a second one hangs below the first.
      float w = max(halves.x, halves.y);
      bool lower = seed > .5;
      vec2 p = vec2(corner.x, corner.y > 0.0 ? 1.9 : -.1 - .7 * dip) * w;
      spot.xy = p;
      float centre = ${middle} * mix(halves.x, halves.y, blend) * (1.0 - aloft);
      vec2 at = vec2(p.x, p.y - centre - aloft * .22 * w);
      if (lower) at = vec2(-at.x, -at.y) * .86;
      float lean = aloft * (lower ? .5 : .35);
      at = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * at;
      view = modelViewMatrix * vec4(0.0, centre + .5 * aloft * age * age, 0.0, 1.0);
      view.xy += at * scale;
      if (lower && aloft < .5) look.w = 0.0;
    } else if (kind < 2.5) {
      view = modelViewMatrix * vec4(path(age, ${drag.clod}, .12), 1.0);
      float turn = seed * 6.28 + 9.0 * (1.0 - exp(-2.0 * age)) * (seed - .5) * 4.0;
      view.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * corner * vec2(size, size * (.5 + .5 * fract(seed * 13.0))) * scale;
    } else {
      // A spark is as long as its way during a sixtieth of a second, and never thinner than a pixel.
      vec4 head = modelViewMatrix * vec4(path(age, ${drag.spark.toFixed(1)}, .5), 1.0);
      vec4 tail = modelViewMatrix * vec4(path(max(0.0, age - .016), ${drag.spark.toFixed(1)}, .5), 1.0);
      vec2 along = head.xy / -head.z - tail.xy / -tail.z;
      float far = length(along);
      along = far > 1e-5 ? along / far : vec2(0.0, 1.0);
      float thin = max(size, 1.1 * pixel * -head.z / scale);
      view = corner.y > 0.0 ? head : tail;
      view.xy += (vec2(along.y, -along.x) * corner.x + along * corner.y) * thin * scale;
      look.w = min(1.0, 1.4 * size / thin) * step(.05, -head.z);
    }

    // What is beside or right behind the burst must not cut the gas in two.
    float range = length(view.xyz), nearer = max(.15, 1.0 - towards * (kind < .5 ? .2 : 1.0) / max(range, .01));
    if (kind > .5 && kind < 1.5 && aloft < .5) {
      // The front of the gas lies on the ground.
      float height = cameraPosition.y - modelMatrix[3].y - .03, fall = -(transpose(mat3(viewMatrix)) * view.xyz).y;
      if (height > 0.0 && fall > height) nearer = min(nearer, height / fall);
    }
    view.xyz *= nearer;
    look.w *= smoothstep(.25, .9, range);
    gl_Position = life < 1.0 && look.w > 0.0 ? projectionMatrix * view : vec4(0.0, 0.0, 2.0, 1.0);
    // Keeps the picture flat on the screen however its card leans.
    spot *= gl_Position.w;
  }`

const fragmentShader = `
  uniform sampler2D sheet;
  uniform float age, aloft, blend, flip, fire, cover, front, dip;
  uniform vec2 halves;
  uniform vec4 cells;
  uniform vec3 sun, sky, smoke, dust, room;
  varying vec3 spot;
  varying vec4 look;

  // Light of its own, of the sun and of the sky, each with the depth of the gas already in it, and what it hides.
  vec4 cell(vec2 p, vec2 tile) {
    vec2 uv = clamp(vec2(.5 + .5 * p.x * flip, .5 * p.y + .05), .004, .996);
    vec4 c = texture2D(sheet, vec2(tile.x + uv.x, ${side}.0 - 1.0 - tile.y + uv.y) / ${side}.0);
    return vec4(c.rgb * c.rgb, c.a);
  }

  // Soot glows faintly red when it is hardly hot, then orange and at last nearly white.
  vec3 glow(float heat) {
    return vec3(1.0, .18 + .54 * pow(heat, .6), .012 + .27 * pow(heat, 1.3)) * 5.6 * pow(heat, 1.6) / (heat + .22);
  }

  void main() {
    float kind = look.x, life = look.y, seed = look.z;
    vec2 at = spot.xy / spot.z;
    vec3 flame = vec3(1.0, .36, .09) * fire * 2.2 * exp(-11.0 * age);
    vec3 light = vec3(0.0);
    float alpha = 0.0;

    if (kind < .5) {
      float r = length(at);
      if (r >= 1.0) discard;
      vec4 c = cell(at * vec2(.62, .5) + vec2(0.0, .62), vec2(2.0, 4.0));
      alpha = c.a * (1.0 - smoothstep(.35, 1.0, r)) * .34 * smoothstep(0.0, .05, age) * (1.0 - smoothstep(.2, 1.0, life));
      light = dust * (sky * .5 + sun * (.35 + .8 * c.g) + flame) * alpha;
    } else if (kind < 1.5) {
      // Walls at both sides and a ceiling hold the gas back.
      float held = smoothstep(0.0, .4, room.x + at.x) * smoothstep(0.0, .4, room.y - at.x) * smoothstep(0.0, .5, room.z - at.y);
      float w = mix(halves.x, halves.y, blend), x = at.x / (.84 * w), low = .7 * dip * w * sqrt(max(0.0, 1.0 - x * x));
      if (at.y < 1.1) at.y = (at.y + low) * 1.1 / (1.1 + low);
      vec4 c = mix(cell(at / halves.x, cells.xy), cell(at / halves.y, cells.zw), blend);
      c *= mix(smoothstep(0.0, .1 * w, at.y), smoothstep(0.0, .34 * w, at.y), aloft);
      // Nothing of the skirt of dust may stick out at the sides, where it has no depth.
      c *= held * (1.0 - smoothstep(.62, .9, abs(at.x) / w) * (1.0 - smoothstep(0.0, .4 * w, at.y)));
      // The gas is thick at first. It thins out sooner than in the simulation, as people have to see again.
      float thin = cover * (1.0 - smoothstep(.08, .9, life));
      float dense = 1.0 - pow(1.0 - c.a, 1.0 + 1.6 * exp(-5.0 * life)), full = dense / max(c.a, .02);
      float heat = min(1.0, c.r / max(c.a, .02)) * fire;
      light = glow(heat) * dense + smoke * (sun * .62 * front * c.g + sky * .22 * c.b) * full * thin;
      alpha = dense * mix(thin, 1.0, min(1.0, heat * 6.0));
    } else if (kind < 2.5) {
      float angle = atan(at.y, at.x), edge = .72 + .2 * sin(angle * 3.0 + seed * 40.0) + .1 * sin(angle * 7.0 + seed * 90.0);
      alpha = 1.0 - smoothstep(edge - .12, edge, length(at));
      alpha *= 1.0 - smoothstep(.8, 1.0, life);
      light = dust * .3 * (sky + sun + flame) * alpha;
    } else {
      float fade = 1.0 - life;
      float shape = (1.0 - at.x * at.x) * (1.0 - at.y * at.y);
      light = mix(vec3(1.0, .2, .03), vec3(1.0, .58, .2), fade * fade) * shape * fade * (6.0 + 12.0 * seed) * fire;
    }
    gl_FragColor = vec4(light, alpha) * look.w;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

const sunward = new Vector3()
const sideways = new Vector3()
const towardsView = new Quaternion()

// A handful of bursts at once, each a single draw: dust along the ground, gas, clods and sparks.
export class Explosions extends Group {
  private readonly bursts: Burst[] = []
  private readonly seen = new WeakSet<Grenade | Detonation>()
  private readonly world: readonly Solid[]
  private readonly sunlight: Point
  private readonly probes: Data3DTexture | undefined
  private readonly sunny: Color
  private next = 0
  private unseen = true

  constructor(sheet: Texture, world: readonly Solid[], sunlight: Point, probes: Data3DTexture | undefined, warmth: Color) {
    super()
    this.world = world
    this.sunlight = sunlight
    this.probes = probes
    this.sunny = sunTint.clone().multiply(warmth)
    const card = new PlaneGeometry(2, 2)
    for (let i = 0; i < capacity; i++) {
      const mesh = new Mesh(shards(card), material(sheet))
      // The first burst has to be drawn wherever it is, see prime().
      mesh.visible = mesh.frustumCulled = false
      // After marks and soot on the same ground.
      mesh.renderOrder = 1
      this.bursts.push({ kind: 'he', birth: -Infinity, scale: 1, slow: 1, mesh })
      this.add(mesh)
    }
  }

  private start(item: Grenade | Detonation, kind: Burst['kind'], birth: number, camera: Camera) {
    const burst = this.bursts[this.next++ % capacity]!
    const { mesh } = burst, { uniforms } = mesh.material
    const scale = burst.scale = sizes[kind]
    burst.kind = kind
    burst.birth = birth
    burst.slow = kind === 'detonated' ? 1.5 : 1

    // The picture stands on the ground unless that is too far below.
    const origin = mesh.position.copy(item.position)
    const floor = trace(this.world, origin, down, 0, 12)
    const aloft = !floor || floor.distance > grounded * scale
    if (floor && !aloft) origin.y -= floor.distance
    mesh.scale.setScalar(scale)
    mesh.updateMatrixWorld()

    const above = { x: origin.x, y: origin.y + .3, z: origin.z }
    const shade = ambientAt(this.probes, above, uniforms.sky!.value as Color)
    const sunlit = !trace(this.world, { ...above, y: above.y + .6 * scale }, this.sunlight)
    uniforms.sun!.value.copy(this.sunny).multiplyScalar(sunlit ? 1 : 0)
    if (!sunlit) shade.multiplyScalar(1.1)
    uniforms.aloft!.value = aloft ? 1 : 0
    uniforms.ground!.value = aloft ? floor ? -floor.distance / scale + .01 : -100 : .012
    const ceiling = trace(this.world, above, up, 0, 6 * scale)
    uniforms.room!.value.z = ceiling ? .3 + ceiling.distance / scale : 99
    uniforms.fire!.value = kind === 'flash' ? 0 : 1
    uniforms.cover!.value = kind === 'flash' ? .42 : 1
    uniforms.smoke!.value.setRGB(1, .98, .95).multiplyScalar(kind === 'flash' ? 4 : 1)

    // The light in the pictures comes from the left. Turn them over if the sun is on the right.
    sunward.copy(this.sunlight).normalize().applyQuaternion(towardsView.copy(camera.quaternion).invert())
    uniforms.flip!.value = sunward.x > 0 ? -1 : 1
    uniforms.front!.value = MathUtils.lerp(.6, 1.1, MathUtils.smoothstep(sunward.z, -.7, .7))
    this.scatter(mesh.geometry, origin, scale, aloft, kind)
  }

  // How far it is from a place to the next wall, in metres of the burst.
  private gap(from: Point, x: number, y: number, z: number, scale: number, reach: number) {
    const hit = trace(this.world, from, { x, y, z }, 0, reach * scale)
    return hit ? hit.distance / scale : reach
  }

  // Throws the bits in all directions, as far as the next wall.
  private scatter(geometry: InstancedBufferGeometry, origin: Point, scale: number, aloft: boolean, kind: Burst['kind']) {
    let seed = this.next * 7919
    const random = () => {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0
      return seed / 2 ** 32
    }
    const way = geometry.getAttribute('way'), trait = geometry.getAttribute('trait')
    const from = { x: origin.x, y: origin.y + .25, z: origin.z }
    let i = 0
    const put = (x: number, y: number, z: number, size: number, life: number, mark = random()) => {
      way.setXYZ(i, x, y, z)
      trait.setXYZW(i, trait.getX(i), size, life, mark)
      i++
    }

    for (let n = 0; n < counts.dust; n++) {
      const angle = (n + random() * .7) * 2 * Math.PI / counts.dust, x = Math.sin(angle), z = Math.cos(angle)
      const reach = 1.3 + .9 * random(), free = this.gap(from, x, 0, z, scale, reach + .5) - .5
      const speed = drag.dust * Math.max(.1, Math.min(reach, free))
      put(x * speed, 0, z * speed, .75 + .4 * random(), (kind === 'flash' ? .6 : .9) + .5 * random())
    }
    for (let n = 0; n < counts.gas; n++) put(0, 0, 0, 1, lasting, n)
    for (let n = 0; n < counts.clod + counts.spark; n++) {
      const clod = n < counts.clod, angle = 2.4 * n + random(), y = aloft ? 2 * random() - 1 : .12 + .88 * random()
      const level = Math.sqrt(1 - y * y), x = Math.sin(angle) * level, z = Math.cos(angle) * level
      const speed = clod ? 3 + 7 * random() : 14 + 50 * random() ** 1.5, slows = clod ? drag.clod : drag.spark
      const life = clod ? .8 + .5 * random() : .18 + .8 * random() ** 2
      // It is over when it meets a wall.
      const way = this.gap(from, x, y, z, scale, speed / slows) * slows / speed
      put(x * speed, y * speed, z * speed, clod ? .014 + .024 * random() : .006 + .006 * random(),
        way < 1 ? Math.min(life, -Math.log(1 - way) / slows) : life)
    }
    way.needsUpdate = trait.needsUpdate = true
  }

  update(time: number, items: readonly (Grenade | Detonation)[], camera: Camera, pixel: number) {
    for (const item of items) {
      if (item.burst === undefined || item.kind === 'smoke' || this.seen.has(item)) continue
      this.seen.add(item)
      this.start(item, item.kind, item.burst, camera)
    }

    const right = sideways.set(1, 0, 0).applyQuaternion(camera.quaternion)
    for (const { mesh, birth, slow, scale } of this.bursts) {
      const age = Math.max(0, time - birth) / slow
      mesh.visible = age < lasting
      if (!mesh.visible) continue
      const { uniforms } = mesh.material
      const frame = last * (age / lasting) ** (1 / pace), first = Math.min(last - 1, Math.floor(frame))
      uniforms.age!.value = age
      uniforms.scale!.value = scale
      uniforms.blend!.value = frame - first
      uniforms.halves!.value.set(halves[first]!, halves[first + 1]!)
      uniforms.cells!.value.set(first % side, Math.floor(first / side), (first + 1) % side, Math.floor((first + 1) / side))
      uniforms.pixel!.value = pixel
      uniforms.towards!.value = this.clearance(mesh.position, camera.position, scale)
      const { x, y, z } = mesh.position, rise = camera.position.y - y, heart = { x, y: y + .6 * scale, z }
      uniforms.room!.value.x = this.gap(heart, -right.x, -right.y, -right.z, scale, 4)
      uniforms.room!.value.y = this.gap(heart, right.x, right.y, right.z, scale, 4)
      uniforms.dip!.value = uniforms.aloft!.value ? 0 : Math.max(0, rise / Math.hypot(camera.position.x - x, rise, camera.position.z - z))
    }

    if (this.unseen) this.bursts[0]!.mesh.visible = true
    this.unseen = false
  }

  // A driver builds its pipeline for something when that is first drawn, which can take 50 ms. The
  // next frame therefore draws a burst that is long over, so none of it shows.
  prime() {
    this.unseen = true
  }

  get active() { return this.bursts.some(({ mesh }) => mesh.visible) }

  // How far the gas may come towards the eye without passing what is in between.
  private clearance(origin: Vector3, eye: Vector3, scale: number) {
    const start = { x: origin.x, y: origin.y + .5 * scale, z: origin.z }
    const ray = sunward.set(eye.x - start.x, eye.y - start.y, eye.z - start.z), range = ray.length()
    const reach = nearest * scale
    const hit = trace(this.world, start, ray.normalize(), 0, Math.min(range, reach))
    return Math.max(0, (hit ? hit.distance - .05 : Math.min(reach, .6 * range)))
  }

  // How hard the ground shakes under somebody at a place: 1 right beside a grenade.
  tremor(time: number, at: Point) {
    let force = 0
    for (const { kind, birth, scale, mesh: { position: { x, y, z } } } of this.bursts) {
      const age = time - birth
      if (kind === 'flash' || age < 0 || age > .6) continue
      const near = 1 - Math.hypot(at.x - x, at.y - y, at.z - z) / (11 * scale)
      if (near > 0) force += near * near * Math.exp(-7 * age)
    }
    return Math.min(1.5, force)
  }

  reset() {
    for (const burst of this.bursts) {
      burst.birth = -Infinity
      burst.mesh.visible = false
    }
  }
}

function shards(card: BufferGeometry) {
  const geometry = new InstancedBufferGeometry()
  geometry.index = card.index
  geometry.setAttribute('position', card.getAttribute('position'))
  geometry.setAttribute('way', new InstancedBufferAttribute(new Float32Array(3 * pieces), 3))
  const trait = new InstancedBufferAttribute(new Float32Array(4 * pieces), 4)
  geometry.setAttribute('trait', trait)
  let i = 0
  for (const name of ['dust', 'gas', 'clod', 'spark'] as const) {
    for (let n = 0; n < counts[name]; n++) trait.setX(i++, kinds[name])
  }
  return geometry
}

function material(sheet: Texture) {
  return new ShaderMaterial({
    uniforms: {
      sheet: { value: sheet }, age: { value: lasting }, scale: { value: 1 }, aloft: { value: 0 }, ground: { value: 0 },
      halves: { value: new Vector2(1, 1) }, cells: { value: new Vector4() }, blend: { value: 0 }, towards: { value: 0 }, dip: { value: 0 },
      pixel: { value: .001 }, flip: { value: 1 }, front: { value: 1 }, fire: { value: 1 }, cover: { value: 1 },
      sun: { value: new Color() }, sky: { value: new Color() }, smoke: { value: new Color(1, 1, 1) },
      dust: { value: new Color(.52, .48, .43) }, room: { value: new Vector3(99, 99, 99) },
    },
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    // Light is added to what the gas leaves of the picture behind it. Alpha keeps only that share.
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  })
}
