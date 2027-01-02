import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Vector3, type Texture,
} from 'three'
import { choices } from '../choices.ts'
import { Frame, type Fabric } from '../fabric.ts'
import { river } from './elevations.ts'
import type { Skins } from './finishes.ts'
import { card, facing } from '../flora.ts'
import type { Kit } from './kit.ts'
import { ridge } from './roofs.ts'

const middle = 54

// Ridges fade into the mist one behind another, as in an ink landscape.
function hills() {
  const group = new Group()
  const layers = [
    { radius: 118, base: 3, rise: 15, near: 0x3f5149, far: 0x7f908c, seed: 3 },
    { radius: 158, base: 11, rise: 25, near: 0x66797a, far: 0x9aa8a9, seed: 11 },
    { radius: 205, base: 20, rise: 40, near: 0x8596a0, far: 0xaeb8bc, seed: 23 },
  ]
  layers.forEach(({ radius, base, rise, near, far, seed }, i) => {
    const count = 220
    const height = (a: number) => {
      let sum = 0
      for (const [k, w] of [[3, .5], [5, .32], [9, .2], [17, .1], [31, .05], [63, .028], [101, .016]] as const)
        sum += w * Math.sin(k * a + seed * k * 1.7)
      // The river leaves the valley to the west.
      const gap = 1 - .72 * Math.exp(-(((a - Math.PI) / .5) ** 2))
      return (base + rise * Math.max(.04, .5 + .55 * sum)) * gap
    }
    const position: number[] = []
    const color: number[] = []
    const index: number[] = []
    const rows = 5
    for (let j = 0; j <= count; j++) {
      const a = 2 * Math.PI * j / count
      const top = height(j === count ? 0 : a)
      for (let k = 0; k < rows; k++) {
        const t = k / (rows - 1)
        position.push(middle + Math.cos(a) * (radius + 6 * (1 - t)), -4 + (top + 4) * t, middle + Math.sin(a) * (radius + 6 * (1 - t)))
        const mix = Math.min(1, Math.max(0, (t * top + 1) / (base + rise * .55)))
        for (const shift of [16, 8, 0]) {
          const [p, q] = [(far >> shift & 255) / 255, (near >> shift & 255) / 255]
          color.push((p + (q - p) * mix) ** 2.2)
        }
        if (j < count && k < rows - 1) {
          const q = j * rows + k
          index.push(q, q + 1, q + rows, q + 1, q + rows + 1, q + rows)
        }
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
    geometry.setIndex(index)
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, fog: false }))
    mesh.renderOrder = -.9 + i * -.01
    group.add(mesh)
  })
  return group
}

// Slow brown water under the quay, with the sky on it.
function water(swell: Texture) {
  const clock = { value: 0 }
  const material = new MeshStandardMaterial({ color: 0x27302a, roughness: .07, envMapIntensity: 5 })
  material.name = 'river'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { swell: { value: swell }, clock })
    shader.vertexShader = 'varying vec2 bank;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      bank = (modelMatrix * vec4(position, 1.0)).xz;`)
    shader.fragmentShader = 'uniform sampler2D swell;\nuniform float clock;\nvarying vec2 bank;\n' + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `
        vec3 broad = texture2D(swell, bank / 13.0 + clock * vec2(.004, .021)).rgb - .5;
        vec3 fine = texture2D(swell, bank.yx / 4.1 + clock * vec2(.017, -.012)).rgb - .5;
        vec2 slope = (broad.xy * .16 + fine.yx * .09) * (1.0 - smoothstep(20.0, 120.0, length(vViewPosition)));
        normal = normalize((viewMatrix * vec4(-slope.x, 1.0, -slope.y, 0.0)).xyz);
      `)
      .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(.05, .24, smoothstep(10.0, 90.0, length(vViewPosition)));')
  }
  // It runs on below the quay to the foot of the houses at both of its ends.
  const mesh = new Mesh(new PlaneGeometry(193, 330).rotateX(-Math.PI / 2), material)
  mesh.position.set(3.6 - 96.5, river, middle)
  mesh.receiveShadow = true
  return { mesh, clock }
}

// A plain house beyond the playable streets, seen only over the walls.
function distantHouse(fabric: Fabric, skins: Skins, x: number, z: number, w: number, d: number, base: number, top: number, yaw: number) {
  const f = new Frame(fabric, x, z, [Math.sin(yaw), Math.cos(yaw)])
  f.block(skins.lime, 0, (base + top) / 2, 0, w, top - base, d, { grain: 1.5, eaves: top }, 'bt')
  const lift = top + d / 2 * .5
  for (const side of [1, -1]) {
    const p = f.at(0, 0, side * d / 2)
    const g = new Frame(fabric, p.x, p.z, [f.out.x * side, f.out.z * side])
    fabric.quad(skins.roof, g.at(-w / 2 - .3, top - .22, .5), g.at(w / 2 + .3, top - .22, .5), g.at(-w / 2 - .3, lift, -d / 2),
      g.at(w / 2 + .3, lift, -d / 2), { tint: 0x9aa3a6, grain: 1.5 })
    fabric.quad(skins.plank, g.at(-w / 2, top - .05, 0), g.at(w / 2, top - .05, 0), g.at(-w / 2, top - .27, .49),
      g.at(w / 2, top - .27, .49), { grain: 1.5, cast: false })
    for (const u of [-.3, 0, .3])
      g.pane(u && side > 0 ? skins.glow : skins.glass, u * w, top - 1.5, .02, .9, 1.1, { tint: u && side > 0 ? 0xd9893f : 0x10161a })
    const q = f.at(side * w / 2, 0, 0)
    const end = new Frame(fabric, q.x, q.z, [f.right.x * side, f.right.z * side])
    end.fabric.quad(skins.lime, end.at(-d / 2, top - .02, .01), end.at(d / 2, top - .02, .01), end.at(0, lift - .05, .01),
      end.at(0, lift - .05, .01), { grain: 1.5 })
  }
  ridge(f, skins, -w / 2 - .3, w / 2 + .3, lift - .03, 0, .24)
}

export function outskirts(kit: Kit) {
  const { fabric, skins } = kit
  // West bank, across the river.
  for (const [x, z, w, d, yaw] of [
    [-52, 6, 12, 7, 1.4], [-56, 24, 9, 6, 1.7], [-49, 40, 11, 7, 1.5], [-55, 58, 13, 7, 1.62], [-50, 78, 10, 6, 1.5], [-57, 96, 12, 8, 1.7],
    [-53, 116, 10, 7, 1.4],
  ] as const) distantHouse(fabric, skins, x, z, w, d, -1.6, 5 + (Math.abs(x * z) % 3), yaw)
  const { between } = choices(4, 4)
  for (let z = -40; z < 160; z += between(5, 9)) {
    const s = between(1.7, 2.7)
    const x = -44 - between(0, 5)
    for (let i = 0; i < 9; i++) {
      const at = new Vector3(x + between(-2, 2) * s, between(.3, 2.6) * s - 1, z + between(-2, 2) * s)
      card(kit, (['crownA', 'crownB', 'crownC'] as const)[i % 3]!, at, 2.3 * s, 2 * s, facing(Math.PI / 2 + between(-.5, .5)),
        { tint: 0xc4ccb4, from: -.5, normal: new Vector3(.4, .85, 0).normalize() })
    }
  }

  // Roofs and groves over the outer walls.
  for (const [x, z, w, d, top, yaw] of [
    [18, -7, 13, 8, 7.4, .1], [44, -9, 15, 8, 8.4, -.05], [74, -8, 14, 8, 8, .08], [101, -4, 11, 8, 7.6, -.12], [118, 18, 14, 8, 8.6, 1.5],
    [120, 44, 13, 8, 8, 1.62], [118, 72, 12, 8, 8.4, 1.5], [116, 100, 13, 8, 8, 1.7], [88, 118, 14, 8, 8.2, .06],
    [58, 119, 13, 8, 8.8, -.08], [28, 117, 13, 8, 8, .05],
  ] as const) distantHouse(fabric, skins, x, z, w, d, 0, top, yaw)
}

export function valley(swell: Texture) {
  const { mesh, clock } = water(swell)
  const land = hills()
  land.add(mesh)
  return { land, clock }
}
