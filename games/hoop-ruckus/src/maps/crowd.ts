import {
  BufferAttribute, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, MeshDepthMaterial, MeshNormalMaterial, Object3D, RGBADepthPacking,
  SphereGeometry, type WebGLProgramParametersWithUniforms,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { loft, sweep } from '../render/sculpt.ts'
import { Surface } from '../render/surface.ts'
import { shapes } from '../render/veil.ts'
import { Random } from '../simulation/random.ts'

const shirts = [0xff6a4d, 0xffc93c, 0x2f9fa0, 0x7a68d8, 0xf08fa0, 0xfff0d2, 0x4d9a58, 0x3f7fc4]
const skins = [0xf0c09a, 0xd99b6c, 0xb0744a, 0x8a5233, 0x5f3823, 0xe8ae84]
const hairs = [0x2b1a1c, 0x4a2b1d, 0x8a4a22, 0xd9a441, 0x3a3348, 0xc9c4d6]

// Which instance color paints a part.
const role = { shirt: 0, skin: 1, hair: 2, shorts: 3, dark: 4 }
// What somebody has on their head besides short hair.
const heads = { any: 0, long: 1, cap: 2, bun: 3 }

// Tags a part with its role, with who has it, and arms with a side so the shader can raise them.
function part(geometry: BufferGeometry, paint: number, arm = 0, head = heads.any) {
  geometry.deleteAttribute('uv')
  const { count } = geometry.getAttribute('position')
  for (const [name, value] of [['role', paint], ['arm', arm], ['head', head]] as const) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(count).fill(value), 1))
  }
  return geometry
}

const lump = (w: number, h: number, d: number, x: number, y: number, z: number, detail = 8) =>
  new SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(w, h, d).translate(x, y, z)

// Someone sitting on the edge with their legs over the side. The seat is the origin.
function spectator() {
  const parts = [
    part(loft([{ y: 0, rx: 0.14, rz: 0.12 }, { y: 0.06, rx: 0.165, rz: 0.13 }, { y: 0.33, rx: 0.165, rz: 0.11 }, { y: 0.43, rx: 0.09, rz: 0.075 }, { y: 0.45, rx: 0 }], 12, 1), role.shirt),
    part(lump(0.052, 0.07, 0.052, 0, 0.45, 0), role.skin),
    part(lump(0.135, 0.138, 0.132, 0, 0.6, 0.01, 12), role.skin),
    part(new SphereGeometry(0.146, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.38).translate(0, 0.615, -0.012), role.hair),
    part(lump(0.026, 0.007, 0.01, 0, 0.548, 0.128, 6), role.dark),
    part(lump(0.15, 0.17, 0.085, 0, 0.545, -0.075), role.hair, 0, heads.long),
    part(new SphereGeometry(0.155, 12, 4, 0, Math.PI * 2, 0, Math.PI * 0.46).rotateX(-0.12).translate(0, 0.625, 0), role.shorts, 0, heads.cap),
    part(lump(0.105, 0.012, 0.09, 0, 0.665, 0.155), role.shorts, 0, heads.cap),
    part(lump(0.068, 0.062, 0.068, 0, 0.785, -0.045), role.hair, 0, heads.bun),
  ]
  for (const side of [-1, 1]) {
    parts.push(
      part(lump(0.017, 0.023, 0.01, side * 0.047, 0.612, 0.139, 6), role.dark),
      part(lump(0.024, 0.036, 0.02, side * 0.137, 0.6, 0.005, 6), role.skin),
      part(sweep([[side * 0.08, 0.05, -0.02], [side * 0.088, 0.06, 0.22], [side * 0.09, -0.05, 0.33], [side * 0.09, -0.07, 0.33]], [0.07, 0.08, 0.068, 0], 1, 8, 2), role.shorts),
      part(sweep([[side * 0.09, -0.04, 0.33], [side * 0.09, -0.24, 0.335], [side * 0.09, -0.44, 0.33]], [0.05, 0.046, 0.036], 1, 7, 2), role.skin),
      part(lump(0.05, 0.042, 0.088, side * 0.09, -0.45, 0.37), role.dark),
      part(sweep([[side * 0.13, 0.385, 0], [side * 0.2, 0.33, 0.005], [side * 0.222, 0.235, 0.03], [side * 0.222, 0.225, 0.034]], [0.04, 0.062, 0.056, 0], 1, 8, 2), role.shirt, side),
      part(sweep([[side * 0.22, 0.25, 0.03], [side * 0.215, 0.16, 0.08], [side * 0.165, 0.1, 0.2]], [0.04, 0.038, 0.03], 1, 7, 2), role.skin, side),
      part(lump(0.04, 0.036, 0.046, side * 0.155, 0.095, 0.232), role.skin, side),
    )
  }
  return mergeGeometries(parts)
}

// A place to sit, with the seat at y and the spectator facing yaw.
export interface Seat { x: number; y: number; z: number; yaw: number }

export interface Crowd {
  mesh: InstancedMesh
  // Seconds of continuous time, and excitement from 0 (watching) to 1 (on their feet).
  update: (time: number, cheer: number) => void
}

// Fills a row of seats along x, with uneven gaps. `skip` leaves room for whatever is in the way.
export function row(random: Random, from: number, to: number, y: number, z: number, skip: (x: number) => boolean = () => false, gap: readonly [number, number] = [0.5, 0.95]) {
  const seats: Seat[] = []
  for (let x = from; x < to; x += random.between(...gap)) {
    if (!skip(x)) seats.push({ x, y, z: z + random.between(-0.06, 0.06), yaw: random.between(-0.22, 0.22) })
  }
  return seats
}

export function buildCrowd(seats: readonly Seat[], tops: readonly number[] = shirts): Crowd {
  const random = new Random(23)
  const geometry = spectator()
  const count = seats.length
  const color = new Color()
  const paints = (name: string, palette: readonly number[]) => {
    const values = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) color.set(palette[Math.floor(random.next() * palette.length)]!).toArray(values, i * 3)
    geometry.setAttribute(name, new InstancedBufferAttribute(values, 3))
  }
  paints('shirtTint', tops)
  paints('skinTint', skins)
  paints('hairTint', hairs)
  paints('shortsTint', [0x1f4b78, 0xfff0d2, 0x3a3348, 0xb9563f, 0x2f7f80])
  geometry.setAttribute('phase', new InstancedBufferAttribute(Float32Array.from(seats, () => random.next()), 1))
  // Half of them have nothing but short hair.
  geometry.setAttribute('wears', new InstancedBufferAttribute(Float32Array.from(seats, () => Math.max(0, Math.floor(random.next() * 6) - 2)), 1))

  const uniforms = { time: { value: 0 }, cheer: { value: 0 } }
  const move = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float role; attribute float arm; attribute float head; attribute float phase; attribute float wears;
        attribute vec3 shirtTint; attribute vec3 skinTint; attribute vec3 hairTint; attribute vec3 shortsTint;
        uniform float time; uniform float cheer;
        varying vec3 vPaint;

        // Fans get going at slightly different moments, and some stay calmer than others.
        float moodOf() { return smoothstep(phase * 0.35, phase * 0.35 + 0.4, cheer); }
        // Turns an arm up from the shoulder, along with the way its surface faces.
        vec2 raise(vec2 from) {
          float turn = abs(arm) * moodOf() * (2.5 + 0.35 * sin(time * 13.0 + phase * 40.0 + arm));
          return vec2(from.x * cos(turn) + from.y * sin(turn), from.y * cos(turn) - from.x * sin(turn));
        }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.yz = raise(objectNormal.yz);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPaint = role < 0.5 ? shirtTint : role < 1.5 ? skinTint : role < 2.5 ? hairTint : role < 3.5 ? shortsTint : vec3(0.02, 0.012, 0.015);
        // Hats and hair that somebody else has shrink to a point inside the head.
        if (head > 0.5 && abs(head - wears) > 0.5) transformed = vec3(0.0, 0.6, 0.0);
        float mood = moodOf();
        float beat = abs(sin(time * (2.2 + 5.5 * mood) + phase * 6.283));
        transformed.yz = vec2(0.38, 0.0) + raise(transformed.yz - vec2(0.38, 0.0));
        transformed.x += arm * mood * 0.05;
        transformed.y += beat * (0.012 + 0.13 * mood) * step(-0.01, transformed.y);
        transformed.x += sin(time * 1.1 + phase * 11.0) * 0.03 * max(0.0, transformed.y);`)
  }
  const material = new Surface({ roughness: 0.8 }, shader => {
    move(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPaint;')
  })

  const mesh = new InstancedMesh(geometry, material, count)
  const slot = new Object3D()
  seats.forEach(({ x, y, z, yaw }, i) => {
    slot.position.set(x, y, z)
    slot.rotation.y = yaw
    slot.scale.setScalar(random.between(0.86, 1.13))
    slot.updateMatrix()
    mesh.setMatrixAt(i, slot.matrix)
  })
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false

  // Whatever else draws the crowd has to move it in the same way.
  const shape = new MeshNormalMaterial()
  shape.allowOverride = false
  shape.onBeforeCompile = move
  shapes.set(mesh, shape)
  const shadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  shadow.onBeforeCompile = move
  mesh.customDepthMaterial = shadow

  return {
    mesh,
    update: (time, cheer) => {
      uniforms.time.value = time
      uniforms.cheer.value = cheer
    },
  }
}
