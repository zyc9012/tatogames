import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, Matrix4, Mesh, PlaneGeometry, RepeatWrapping, ShaderMaterial, Shape, Vector3, type BufferGeometry, type Texture,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { choices } from '../choices.ts'
import { openLight, toSun, type Clock } from './outdoors.ts'
import { waterline } from './plan.ts'

// The viaduct crosses the lake from the woods in the north to those in the
// south. Its own coordinates run along it, up, and towards the town.
export const span = 15
export const pier = 2.6
export const deck = 15
export const parapet = .9
const arches = 21
export const length = arches * span
const half = 2.3
const angle = Math.atan2(315, 36)
export const line = {
  x: 181, z: -110, half, way: { x: Math.cos(angle), z: Math.sin(angle) }, out: { x: Math.sin(angle), z: -Math.cos(angle) },
}
const frame = new Matrix4().makeBasis(
  new Vector3(line.way.x, 0, line.way.z), new Vector3(0, 1, 0), new Vector3(-line.out.x, 0, -line.out.z),
).setPosition(line.x, 0, line.z)

const fog = `
  vec3 hazy(vec3 colour, float range) { return mix(vec3(.56, .68, .82), colour, exp(-.0000026 * range * range)); }`

function arcade() {
  const base = waterline - 2, open = (span - pier) / 2, spring = deck - 2.1 - open * .98
  const shape = new Shape()
  shape.moveTo(0, base)
  for (let i = 0; i < arches; i++) {
    const middle = (i + .5) * span
    shape.lineTo(middle - open, base)
    for (let k = 0; k <= 16; k++) {
      const turn = Math.PI * (1 - k / 16)
      shape.lineTo(middle + open * Math.cos(turn), spring + open * .98 * Math.sin(turn))
    }
    shape.lineTo(middle + open, base)
  }
  shape.lineTo(length, base)
  shape.lineTo(length, deck + parapet)
  shape.lineTo(0, deck + parapet)

  const bar = (u: number, y: number, o: number, w: number, h: number, d: number) =>
    new BoxGeometry(w, h, d).translate(u, y, o).toNonIndexed()
  const parts: BufferGeometry[] = [new ExtrudeGeometry(shape, { depth: 2 * half, bevelEnabled: false }).translate(0, 0, -half)]
  for (const side of [-1, 1]) {
    parts.push(
      bar(length / 2, deck - .17, side * (half + .1), length, .36, .24),
      bar(length / 2, deck + parapet, side * (half - .1), length, .16, .5),
    )
    for (let i = 0; i <= arches; i++)
      parts.push(bar(i * span, (deck - .4 + base) / 2, side * (half + .08), pier + .3, deck - .4 - base, .3))
  }
  for (const part of parts) part.deleteAttribute('uv')
  return mergeGeometries(parts).applyMatrix4(frame)
}

const glsl = ({ x, z }: { x: number, z: number }) => `vec2(${x.toFixed(4)}, ${z.toFixed(4)})`

function stonework(stone: Texture) {
  stone.wrapS = stone.wrapT = RepeatWrapping
  const mesh = new Mesh(arcade(), new ShaderMaterial({
    uniforms: { stone: { value: stone }, toSun },
    vertexShader: `
      varying vec3 place, face;
      void main() {
        place = position;
        face = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D stone;
      uniform vec3 toSun;
      varying vec3 place, face;
      ${openLight}
      ${fog}
      void main() {
        float u = dot(place.xz, ${glsl(line.way)}), o = dot(place.xz, ${glsl(line.out)});
        vec3 normal = normalize(face);
        float end = step(.6, abs(dot(normal.xz, ${glsl(line.way)})));
        vec2 at = abs(normal.y) > .6 ? vec2(u, o) : vec2(mix(u, o, end), place.y);
        vec3 albedo = texture2D(stone, at / 4.6).rgb * 1.02;
        // Courses of rough blocks, each with a shade of its own.
        vec2 block = vec2(at.x / 1.9 + .5 * mod(floor(at.y / .72), 2.0), at.y / .72);
        vec2 cell = floor(block), edge = abs(fract(block) - .5);
        float soft = clamp(fwidth(block.y) * 1.5, .0, 1.0);
        albedo *= .94 + .11 * fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5);
        albedo *= mix(mix(1.0, .86, smoothstep(.44, .49, max(edge.x + .03, edge.y))), .98, soft);
        // Damp climbs out of the lake, and soot lies under the parapet.
        albedo *= mix(vec3(.48, .52, .44), vec3(1.0), smoothstep(-1.1, 2.6, place.y + sin(u * 1.3) * .3));
        albedo *= mix(1.0, .78, smoothstep(${(deck - 2.5).toFixed(1)}, ${deck.toFixed(1)}, place.y) * (.6 + .4 * sin(u * .9)));
        // Under an arch there is only light from the water.
        float under = smoothstep(-.1, -.6, normal.y) + .35 * end;
        vec3 colour = openLight(albedo, normal, toSun) * mix(1.0, .62, clamp(under, 0.0, 1.0));
        gl_FragColor = vec4(hazy(colour, distance(place, cameraPosition)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  return mesh
}

// A tank engine with its tender and four coaches. It heads along the viaduct,
// and its front is at zero.
const coach = 17
const coaches = 4
const first = 16.2
export const trainLength = first + coaches * (coach + .6)

function carriages() {
  const parts: BufferGeometry[] = [], shade = new Color()
  const add = (geometry: BufferGeometry, tint: number) => {
    const part = geometry.toNonIndexed(), { count } = part.getAttribute('position')
    shade.setHex(tint)
    part.deleteAttribute('uv')
    part.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => shade.toArray()).flat(), 3))
    parts.push(part)
  }
  const box = (u0: number, u1: number, y0: number, y1: number, o: number, tint: number) =>
    add(new BoxGeometry(u1 - u0, y1 - y0, 2 * o).translate((u0 + u1) / 2, deck + (y0 + y1) / 2, 0), tint)
  const black = 0x262a2b, green = 0x2a4a3e, red = 0x9c2f22
  add(new CylinderGeometry(.9, .9, 6.7, 18).rotateZ(Math.PI / 2).translate(-3.7, deck + 2.15, 0), green)
  add(new CylinderGeometry(.94, .94, 1.5, 18).rotateZ(Math.PI / 2).translate(-1, deck + 2.15, 0), black)
  box(-9.6, -7, 1.1, 3.75, 1.35, green)
  box(-9.9, -6.9, 3.75, 3.92, 1.5, black)
  box(-15.6, -10, 1.05, 3.05, 1.35, green)
  box(-15.4, -10.3, 3.05, 3.4, 1.05, 0x161616)
  box(-15.6, -.1, .85, 1.15, 1.25, red)
  for (const [u, r, h] of [[-1.2, .22, 1], [-3.3, .34, .55], [-5, .34, .55]] as const)
    add(new CylinderGeometry(r * 1.1, r, h, 12).translate(u, deck + 3 + h / 2, 0), u > -2 ? black : 0xa98545)
  for (const side of [-1, 1]) for (const [r, places] of [[.8, [-3.1, -4.9, -6.7]], [.46, [-1.1, -10.9, -12.8, -14.7]]] as const)
    for (const u of places) add(new CylinderGeometry(r, r, .16, 18).rotateX(Math.PI / 2).translate(u, deck + r, side * 1.1), red)
  for (let i = 0; i < coaches; i++) {
    const end = -first - i * (coach + .6), start = end - coach
    box(start + .4, end - .4, .45, 1.1, 1.05, 0x1b1d1e)
    box(start, end, 1.1, 2.15, 1.4, 0x6b2119)
    box(start, end, 2.15, 3.2, 1.39, 0xd8ccae)
    box(start, end, 3.2, 3.3, 1.42, 0x6b2119)
    box(start - .05, end + .05, 3.3, 3.62, 1.3, 0x6f757a)
    for (let k = 0; k < 10; k++) {
      const u = start + .9 + k * 1.58
      box(u, u + 1, 2.3, 3.02, 1.41, k % 4 === 1 ? 0x8a6a42 : 0x222b30)
    }
  }
  return mergeGeometries(parts)
}

function rollingStock(clock: Clock) {
  const mesh = new Mesh(carriages(), new ShaderMaterial({
    uniforms: { toSun, train: clock.train, frame: { value: frame } }, vertexColors: true,
    vertexShader: `
      uniform float train;
      uniform mat4 frame;
      varying vec3 place, face, paint;
      varying float along;
      void main() {
        along = position.x + train;
        place = (frame * vec4(along, position.yz, 1.0)).xyz;
        face = mat3(frame) * normal;
        paint = color;
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 toSun;
      varying vec3 place, face, paint;
      varying float along;
      ${openLight}
      ${fog}
      void main() {
        // The woods at both ends swallow it.
        if (along < -6.0 || along > ${(length + 6).toFixed(1)}) discard;
        vec3 normal = normalize(face), eye = normalize(cameraPosition - place);
        vec3 colour = openLight(paint, normal, toSun) + .10 * vec3(.56, .68, .82) * pow(1.0 - max(0.0, dot(eye, normal)), 3.0);
        colour += vec3(1.0, .9, .72) * .5 * pow(max(0.0, dot(normal, normalize(eye + toSun))), 60.0);
        gl_FragColor = vec4(hazy(colour, distance(place, cameraPosition)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  return mesh
}

// Metres per second. Steam stays where it left the chimney and drifts off.
export const pace = 11
const puffs = 46

function steam(stains: Texture, clock: Clock) {
  const plane = new PlaneGeometry(), geometry = new InstancedBufferGeometry()
  geometry.index = plane.index
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('uv', plane.getAttribute('uv'))
  geometry.setAttribute('order', new InstancedBufferAttribute(Float32Array.from({ length: puffs }, (_, i) => i), 1))
  geometry.instanceCount = puffs
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { stains: { value: stains }, toSun, time: clock.time, train: clock.train, frame: { value: frame } },
    transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: `
      uniform float time, train;
      uniform mat4 frame;
      attribute float order;
      varying vec2 coord, grain;
      varying float body;
      void main() {
        // Each instance stands for the next puff whenever a new one leaves the
        // chimney, so its looks go with the number of the puff.
        float puff = floor(time * 4.4) - order, age = (order + fract(time * 4.4)) / 4.4;
        vec3 seed = fract(sin(vec3(puff, puff + 57.0, puff + 113.0) * 12.9898) * 4375.8545);
        float from = train - ${pace.toFixed(1)} * age - 1.2;
        float size = .9 + 1.25 * pow(age, .78);
        vec3 local = vec3(from + .5 * age, ${(deck + 4).toFixed(1)} + 2.3 * pow(age, .62), 1.1 * age);
        local += (seed - .5) * size * vec3(.35, .3, .4);
        vec3 centre = (frame * vec4(local, 1.0)).xyz;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float turn = 6.28 * seed.x + .12 * age * (seed.y - .5);
        vec2 p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size * 1.9;
        coord = position.xy * 2.0;
        grain = uv * .22 + seed.yz;
        body = smoothstep(0.0, .25, age) * (1.0 - smoothstep(3.0, ${(puffs / 4.4).toFixed(2)}, age));
        body *= step(0.0, from) * step(from, ${length.toFixed(1)});
        gl_Position = projectionMatrix * viewMatrix * vec4(centre + right * p.x + up * p.y, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D stains;
      varying vec2 coord, grain;
      varying float body;
      void main() {
        float r = length(coord), curl = texture2D(stains, grain).g;
        float thick = body * smoothstep(1.0, .15, r + .55 * (curl - .5));
        // The sun behind it lights its edges more than its heart.
        vec3 colour = mix(vec3(1.05, 1.0, .93), vec3(.66, .73, .82), .75 * smoothstep(.9, .1, r));
        gl_FragColor = vec4(colour, .62 * thick);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}

// Trees that hide both ends, as upright cutouts that turn towards the camera.
function groves(autumn: Texture) {
  const { between, next } = choices(6, 6), spots: number[] = [], looks: number[] = []
  for (const end of [0, 1]) for (let i = 0; i < 22; i++) {
    const along = between(-20, 9), aside = between(-13, 15), u = end ? length - along : along, high = between(9, 15)
    const p = new Vector3(u, 0, aside).applyMatrix4(frame)
    // The ground rises towards the ends of the viaduct.
    spots.push(p.x, waterline + Math.max(0, 7 - along) * .55 - .4, p.z, high)
    looks.push(Math.floor(next() * 3), between(.72, 1))
  }
  const plane = new PlaneGeometry(), geometry = new InstancedBufferGeometry()
  geometry.index = plane.index
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('uv', plane.getAttribute('uv'))
  geometry.setAttribute('spot', new InstancedBufferAttribute(new Float32Array(spots), 4))
  geometry.setAttribute('look', new InstancedBufferAttribute(new Float32Array(looks), 2))
  geometry.instanceCount = spots.length / 4
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { autumn: { value: autumn } }, alphaToCoverage: true, side: DoubleSide,
    vertexShader: `
      attribute vec4 spot;
      attribute vec2 look;
      varying vec2 coord;
      varying vec3 place;
      varying float tone;
      void main() {
        vec2 away = normalize(cameraPosition.xz - spot.xz);
        place = spot.xyz + (vec3(away.y, 0.0, -away.x) * position.x + vec3(0.0, position.y + .5, 0.0)) * spot.w;
        // Cells eleven to thirteen of the atlas hold whole trees.
        float cell = 11.0 + look.x;
        coord = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + .006 + .988 * uv) / 4.0;
        tone = look.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D autumn;
      varying vec2 coord;
      varying vec3 place;
      varying float tone;
      ${fog}
      void main() {
        vec4 leaf = texture2D(autumn, coord);
        float cover = (leaf.a - .4) / max(fwidth(leaf.a), .0001) + .5;
        if (cover < .02) discard;
        gl_FragColor = vec4(hazy(leaf.rgb * tone, distance(place, cameraPosition)), clamp(cover, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  return mesh
}

// A train comes over the viaduct every minute and a half. At the start of a
// round, and without motion, it is half way across.
const period = 88, lead = 12.5
export const trainAt = (time: number) => pace * ((time + lead) % period) - 15

export function viaduct({ stone, stains, autumn }: Readonly<Record<'stone' | 'stains' | 'autumn', Texture>>, clock: Clock) {
  return new Group().add(stonework(stone), rollingStock(clock), steam(stains, clock), groves(autumn))
}
