import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial,
  PlaneGeometry, ShaderMaterial, Vector3, type Texture,
} from 'three'
import { choices } from '../choices.ts'
import { hour } from './lighting.ts'

// The station lies in a narrow valley. Its own ground ends at the outer walls;
// from there the slopes rise, with the dam closing the valley to the east.
const site = { x0: -2, z0: 5.6, x1: 109.3, z1: 102.2 }
const middle = { x: 54, z: 54 }
const pale = 'vec3(.70, .77, .80)'

function roll(x: number, z: number) {
  const wave = (s: number, o: number) => Math.sin(x * s + o) * Math.cos(z * s * 1.3 + o * 1.7)
  return 2.4 * wave(.045, 1) + 4.6 * wave(.021, 2.3) + 1.1 * wave(.11, .4)
}

export function hill(x: number, z: number) {
  const rise = (d: number, slope: number) => 5.2 + d * slope + roll(x, z) * Math.min(1, d / 25)
  let y = x > site.x1 - .5 ? -3 : 5.2
  if (z < -1) y = Math.max(y, rise(-1 - z, .8))
  if (z > 108) y = Math.max(y, rise(z - 108, .74))
  if (x < -8) y = Math.max(y, rise(-8 - x, .82))
  return Math.min(y, 120)
}

function land(soil: Texture) {
  const step = 5, position: number[] = [], color: number[] = [], uv: number[] = [], index: number[] = []
  const [nx, nz] = [62, 74], [x0, z0] = [-150, -130]
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const [x, z] = [x0 + i * step, z0 + j * step]
    const y = hill(x, z)
    position.push(x, y, z)
    // Moss and needles, lighter where the slope looks into the sun.
    const sunny = .75 + .35 * Math.max(-1, Math.min(1, (x - middle.x - z + middle.z) / 120)),
      shade = sunny * (.8 + .3 * Math.sin(x * .7) * Math.sin(z * .9))
    color.push(1.15 * shade, 1.5 * shade, 1.05 * shade)
    // Unrolled up both sides of the valley, so that the slopes do not stretch it.
    const climb = (y - 5.2) / 6
    uv.push(x / 5 + (x < -8 ? -climb : 0), z / 5 + (x < -8 ? 0 : z < middle.z ? -climb : climb))
    if (i === nx || j === nz) continue
    // Nothing is needed below the station itself.
    if (x > site.x0 - 1 && x + step < site.x1 && z > site.z0 - 1 && z + step < site.z1) continue
    const q = j * (nx + 1) + i
    index.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, map: soil }))
}

// Wooded ridges fade into the mist one behind another.
function ridges() {
  const group = new Group()
  for (const [i, { radius, base, rise, near, far, seed }] of [
    { radius: 168, base: 34, rise: 34, near: [.060, .083, .060], far: [.36, .43, .44], seed: 5 },
    { radius: 205, base: 56, rise: 44, near: [.16, .205, .195], far: [.47, .54, .56], seed: 17 },
    { radius: 238, base: 78, rise: 52, near: [.30, .36, .365], far: [.56, .63, .66], seed: 29 },
  ].entries()) {
    const count = 720, position: number[] = [], color: number[] = [], index: number[] = []
    const { between } = choices(seed, 3)
    const teeth = Array.from({ length: count }, () => between(0, 1))
    for (let j = 0; j <= count; j++) {
      const k = j % count, a = 2 * Math.PI * k / count
      let sum = 0
      for (const [n, w] of [[2, .5], [5, .3], [9, .16], [17, .09], [31, .05]] as const) sum += w * Math.sin(n * a + seed * n * 1.7)
      // The valley opens to the west, downstream.
      const gap = 1 - .55 * Math.exp(-(((a - Math.PI * 1.02) / .42) ** 2))
      const top = (base + rise * (.5 + .5 * sum)) * gap + (k % 2 ? 2.6 : 5.2) * teeth[k]!
      for (const t of [0, .55, 1]) {
        position.push(middle.x + Math.cos(a) * (radius + 9 * (1 - t)), -6 + (top + 6) * t, middle.z + Math.sin(a) * (radius + 9 * (1 - t)))
        for (let c = 0; c < 3; c++) color.push(far[c]! + (near[c]! - far[c]!) * t ** 1.3)
      }
      if (j === count) continue
      for (const r of [0, 1]) {
        const q = j * 3 + r
        index.push(q, q + 1, q + 3, q + 1, q + 4, q + 3)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
    geometry.setIndex(index)
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide }))
    mesh.renderOrder = -.9 - i * .01
    group.add(mesh)
  }
  return group
}

function instanced(count: number) {
  const plane = new PlaneGeometry(), geometry = new InstancedBufferGeometry()
  geometry.index = plane.index
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('uv', plane.getAttribute('uv'))
  geometry.instanceCount = count
  return geometry
}

// Firs on the slopes: upright cutouts that turn towards the camera.
function forest(firs: Texture, clock: { value: number }) {
  const { between, next } = choices(8, 2)
  const spots: number[] = [], looks: number[] = []
  const sun = new Vector3(hour.sunlight.x, 0, hour.sunlight.z).normalize()
  for (let tries = 0; tries < 16000 && spots.length < 4 * 2400; tries++) {
    const [x, z] = [between(-95, 150), between(-95, 200)]
    const gap = Math.max(site.x0 - x, x - site.x1, site.z0 - z, z - site.z1)
    // Keep clear of the station, the dam and the water behind it.
    if (gap < 1.6 || (x > 104 && z > -8 && z < 118) || x > 133) continue
    if (next() < Math.max(0, (gap - 45) / 80)) continue
    const young = gap < 7 || next() < .34
    const high = (young ? between(3, 6.5) : between(10, 19)) * (gap > 40 ? 1.15 : 1)
    spots.push(x, hill(x, z) - (young ? .22 : .05) * high, z, high)
    const [dx, dz] = [middle.x - x, middle.z - z], far = Math.hypot(dx, dz)
    looks.push(Math.floor(next() * (young ? 2 : 4)), .5 + .5 * (dx * sun.x + dz * sun.z) / far, between(.82, 1.12))
  }
  // Undergrowth hides the bare ground above the walls.
  for (let k = 0; k < 420; k++) {
    const side = next() * 3, out = between(1.8, 24)
    const [x, z] = side < 1 ? [between(-12, 104), site.z0 - out] : side < 2 ? [between(-12, 104), site.z1 + out] : [site.x0 - out,
      between(-6, 112)]
    const high = between(1, 2.9)
    spots.push(x, hill(x, z) - .16 * high, z, high)
    looks.push(Math.floor(next() * 2), between(.3, .75), between(.78, 1.05))
  }
  const geometry = instanced(spots.length / 4)
  geometry.setAttribute('spot', new InstancedBufferAttribute(new Float32Array(spots), 4))
  geometry.setAttribute('look', new InstancedBufferAttribute(new Float32Array(looks), 3))
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { firs: { value: firs }, clock }, alphaToCoverage: true, side: DoubleSide,
    vertexShader: `
      uniform float clock;
      attribute vec4 spot;
      attribute vec3 look;
      varying vec2 coord;
      varying vec3 place, tone;
      void main() {
        vec2 away = normalize(cameraPosition.xz - spot.xz);
        float rise = position.y + .5;
        float bend = .012 * rise * rise * sin(clock * .8 + spot.x * .3 + spot.z * .2);
        place = spot.xyz + vec3(away.y, 0.0, -away.x) * (position.x * .5 + bend) * spot.w + vec3(0.0, rise * spot.w, 0.0);
        coord = vec2((look.x + .008 + uv.x * .984) / 4.0, uv.y);
        // Firs across the valley stand in the sun, those below it show their shade.
        tone = look.z * mix(vec3(.80, .98, 1.12), vec3(2.35, 2.2, 1.75), look.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D firs;
      varying vec2 coord;
      varying vec3 place, tone;
      void main() {
        vec4 leaf = texture2D(firs, coord);
        float cover = (leaf.a - .42) / max(fwidth(leaf.a), .0001) + .5;
        if (cover < .02) discard;
        float d = distance(place, cameraPosition);
        float haze = 1.0 - exp(-.0000165 * d * d);
        haze = max(haze, .62 * exp(-max(0.0, place.y - 7.0) / 9.0) * smoothstep(24.0, 95.0, d));
        gl_FragColor = vec4(mix(leaf.rgb * tone, ${pale}, haze), clamp(cover, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = -.5
  return mesh
}

// Banks of mist drift along the slopes. They turn towards the camera and reach
// far enough to cut through the station, so they thin out before its walls.
function mist(stains: Texture, clock: { value: number }) {
  const banks: readonly (readonly [x: number, y: number, z: number, wide: number, high: number])[] = [
    [-34, 13, 40, 120, 17], [-52, 24, 78, 130, 20], [20, 14, -30, 130, 16], [80, 24, -46, 120, 20], [30, 13, 134, 130, 16],
    [78, 24, 150, 130, 20],
    [112, 9, 12, 40, 14], [113, 9, 62, 60, 13], [112, 10, 104, 40, 14], [-70, 40, 20, 150, 26], [60, 42, 176, 170, 26],
    [40, 44, -74, 170, 26],
  ]
  const geometry = instanced(banks.length)
  geometry.setAttribute('bank', new InstancedBufferAttribute(new Float32Array(banks.flatMap(b => [b[0], b[1], b[2]])), 3))
  geometry.setAttribute('size', new InstancedBufferAttribute(new Float32Array(banks.flatMap(b => [b[3], b[4]])), 2))
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { stains: { value: stains }, clock }, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: `
      attribute vec3 bank;
      attribute vec2 size;
      varying vec2 coord, grain, spot;
      varying float seed, veil;
      void main() {
        vec2 away = normalize(cameraPosition.xz - bank.xz);
        coord = uv;
        seed = bank.x * .013 + bank.z * .017;
        // The small banks hang close to the walls: thin, or they would look like smoke.
        grain = uv * size / vec2(120.0, 17.0);
        veil = min(1.0, size.x / 150.0);
        vec3 place = bank + vec3(away.y, 0.0, -away.x) * position.x * size.x + vec3(0.0, position.y * size.y, 0.0);
        spot = place.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D stains;
      uniform float clock;
      varying vec2 coord, grain, spot;
      varying float seed, veil;
      void main() {
        vec2 drift = vec2(clock * .0016, 0.0);
        float broad = texture2D(stains, grain * vec2(.55, .16) + seed + drift, 2.0).g;
        float fine = texture2D(stains, grain * vec2(1.5, .42) - seed + drift * 1.7, 1.5).g;
        float body = smoothstep(.22, .95, .66 * broad + .42 * fine);
        vec2 edge = smoothstep(0.0, .28, coord) * smoothstep(1.0, .55, coord);
        vec2 beyond = max(vec2(${site.x0.toFixed(1)}, ${site.z0.toFixed(1)}) - spot, spot - vec2(${site.x1.toFixed(1)}, ${site.z1.toFixed(1)}));
        float outside = smoothstep(0.0, 4.0, max(beyond.x, beyond.y));
        gl_FragColor = vec4(vec3(.80, .86, .89), .6 * veil * outside * body * edge.x * edge.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}

export function valley(firs: Texture, stains: Texture, soil: Texture) {
  const clock = { value: 0 }
  const group = new Group()
  group.add(land(soil), ridges(), forest(firs, clock), mist(stains, clock))
  return { group, clock }
}
