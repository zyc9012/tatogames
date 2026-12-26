import {
  BufferAttribute, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { loft, sweep } from '../../render/sculpt.ts'
import { halfLength, halfWidth } from '../../simulation/court.ts'
import { Random } from '../../simulation/random.ts'
import { depth } from './pool.ts'

const shirts = [0xff6a4d, 0xffc93c, 0x2f9fa0, 0x7a68d8, 0xf08fa0, 0xfff0d2, 0x4d9a58, 0x3f7fc4]
const skins = [0xf0c09a, 0xd99b6c, 0xb0744a, 0x8a5233, 0x5f3823, 0xe8ae84]
const hairs = [0x2b1a1c, 0x4a2b1d, 0x8a4a22, 0xd9a441, 0x3a3348, 0xc9c4d6]

// Which instance color paints a part.
const role = { shirt: 0, skin: 1, hair: 2, shorts: 3, eyes: 4 }

// Tags a part with its role, and arms with a weight so the shader can raise them.
function part(source: BufferGeometry, paint: number, arm = 0) {
  const geometry = source.index ? source.toNonIndexed() : source
  geometry.deleteAttribute('uv')
  const { count } = geometry.getAttribute('position')
  geometry.setAttribute('role', new BufferAttribute(new Float32Array(count).fill(paint), 1))
  geometry.setAttribute('arm', new BufferAttribute(new Float32Array(count).fill(arm), 1))
  return geometry
}

// Someone sitting on the edge with their legs over the side. The seat is the origin.
function spectator() {
  const parts = [
    part(loft([{ y: 0, rx: 0.15, rz: 0.12 }, { y: 0.06, rx: 0.17, rz: 0.13 }, { y: 0.34, rx: 0.17, rz: 0.11 }, { y: 0.44, rx: 0.08, rz: 0.07 }, { y: 0.46, rx: 0.02 }], 12, 2), role.shirt),
    part(new SphereGeometry(0.135, 14, 10).translate(0, 0.6, 0.01), role.skin),
    part(new SphereGeometry(0.146, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.38).translate(0, 0.615, -0.012), role.hair),
  ]
  for (const side of [-1, 1]) {
    parts.push(part(new SphereGeometry(0.017, 8, 6).scale(1, 1.35, 0.6).translate(side * 0.045, 0.612, 0.141), role.eyes))
    parts.push(part(sweep([[side * 0.08, 0.05, 0], [side * 0.09, 0.06, 0.24], [side * 0.09, -0.04, 0.33]], [0.08, 0.078, 0.066], 1, 7, 2), role.shorts))
    parts.push(part(sweep([[side * 0.09, -0.02, 0.33], [side * 0.09, -0.26, 0.34], [side * 0.09, -0.42, 0.33], [side * 0.09, -0.46, 0.4]], [0.052, 0.045, 0.045, 0.03], 1, 7, 2), role.skin))
    parts.push(part(sweep([[side * 0.17, 0.38, 0], [side * 0.225, 0.2, 0.05], [side * 0.17, 0.1, 0.2], [side * 0.15, 0.09, 0.25]], [0.05, 0.042, 0.036, 0.03], 1, 7, 2), role.skin, side))
  }
  return mergeGeometries(parts)
}

export interface Crowd {
  mesh: InstancedMesh
  // Seconds of continuous time, and excitement from 0 (watching) to 1 (on their feet).
  update: (time: number, cheer: number) => void
}

export function buildCrowd(): Crowd {
  const random = new Random(23)
  const seats: { x: number; y: number; z: number; yaw: number; size: number }[] = []

  // Along the far edge, leaving gaps for the ladders.
  for (let x = -halfLength + 0.5; x < halfLength - 0.3; x += random.between(0.44, 0.72)) {
    if (Math.abs(Math.abs(x) - 7.2) < 0.55) continue
    seats.push({ x, y: depth + 0.11, z: -halfWidth - 0.13, yaw: random.between(-0.25, 0.25), size: random.between(0.86, 1.12) })
  }
  // Around the far corners, clear of the hoops.
  for (const end of [-1, 1]) {
    for (let z = -halfWidth + 0.5; z < -2.4; z += random.between(0.5, 0.75)) {
      seats.push({ x: end * (halfLength + 0.13), y: depth + 0.11, z, yaw: -end * Math.PI / 2 + random.between(-0.2, 0.2), size: random.between(0.86, 1.1) })
    }
  }
  // A second row on low benches behind.
  for (let x = -10.4; x < 10.6; x += random.between(0.6, 1.15)) {
    if (Math.abs(x - 0.8) < 1) continue
    seats.push({ x, y: depth + 0.46, z: -halfWidth - 1.55 + random.between(-0.1, 0.1), yaw: random.between(-0.2, 0.2), size: random.between(0.9, 1.15) })
  }

  const geometry = spectator()
  const count = seats.length
  const color = new Color()
  const paints = (name: string, palette: readonly number[]) => {
    const values = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) color.set(palette[Math.floor(random.next() * palette.length)]!).toArray(values, i * 3)
    geometry.setAttribute(name, new InstancedBufferAttribute(values, 3))
  }
  paints('shirtTint', shirts)
  paints('skinTint', skins)
  paints('hairTint', hairs)
  paints('shortsTint', [0x1f4b78, 0xfff0d2, 0x3a3348, 0xb9563f, 0x2f7f80])
  geometry.setAttribute('phase', new InstancedBufferAttribute(Float32Array.from(seats, () => random.next()), 1))

  const uniforms = { time: { value: 0 }, cheer: { value: 0 } }
  const material = new MeshStandardMaterial({ roughness: 0.8 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float role; attribute float arm; attribute float phase;
        attribute vec3 shirtTint; attribute vec3 skinTint; attribute vec3 hairTint; attribute vec3 shortsTint;
        uniform float time; uniform float cheer;
        varying vec3 vPaint;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPaint = role < 0.5 ? shirtTint : role < 1.5 ? skinTint : role < 2.5 ? hairTint : role < 3.5 ? shortsTint : vec3(0.02, 0.012, 0.015);
        // Fans get going at slightly different moments, and some stay calmer than others.
        float mood = smoothstep(phase * 0.35, phase * 0.35 + 0.4, cheer);
        float beat = abs(sin(time * (2.2 + 5.5 * mood) + phase * 6.283));
        if (abs(arm) > 0.5) {
          float raise = mood * (2.5 + 0.35 * sin(time * 13.0 + phase * 40.0 + arm));
          vec2 from = transformed.yz - vec2(0.38, 0.0);
          transformed.yz = vec2(0.38, 0.0) + vec2(from.x * cos(raise) + from.y * sin(raise), from.y * cos(raise) - from.x * sin(raise));
          transformed.x += arm * mood * 0.05;
        }
        transformed.y += beat * (0.012 + 0.13 * mood) * step(-0.01, transformed.y);
        transformed.x += sin(time * 1.1 + phase * 11.0) * 0.03 * max(0.0, transformed.y);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPaint;')
  }

  const mesh = new InstancedMesh(geometry, material, count)
  const slot = new Object3D()
  seats.forEach(({ x, y, z, yaw, size }, i) => {
    slot.position.set(x, y, z)
    slot.rotation.y = yaw
    slot.scale.setScalar(size)
    slot.updateMatrix()
    mesh.setMatrixAt(i, slot.matrix)
  })
  mesh.receiveShadow = true
  mesh.frustumCulled = false

  return {
    mesh,
    update: (time, cheer) => {
      uniforms.time.value = time
      uniforms.cheer.value = cheer
    },
  }
}
