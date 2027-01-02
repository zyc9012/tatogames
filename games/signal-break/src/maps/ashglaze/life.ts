import {
  InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, Vector3,
} from 'three'
import { choices } from '../choices.ts'
import { Frame } from '../fabric.ts'
import { timber } from './finishes.ts'
import type { Kit } from './kit.ts'
import { mx, mz } from './plan.ts'

// Thin smoke from the kilns that are cooling down, as a string of soft puffs.
export function kilnSmoke() {
  const mouths = [[503, 17.8, 222, 1], [431, 16, 107, .8]] as const
  const puffs = 9
  const plane = new PlaneGeometry()
  const geometry = new InstancedBufferGeometry()
  geometry.index = plane.index
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('uv', plane.getAttribute('uv'))
  const start: number[] = []
  const order: number[] = []
  for (const [x, y, z, size] of mouths) for (let i = 0; i < puffs; i++) {
    start.push(mx(x), y, mz(z))
    order.push(i / puffs, size)
  }
  geometry.setAttribute('start', new InstancedBufferAttribute(new Float32Array(start), 3))
  geometry.setAttribute('order', new InstancedBufferAttribute(new Float32Array(order), 2))
  geometry.instanceCount = mouths.length * puffs
  const clock = { value: 0 }
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { clock }, transparent: true, depthWrite: false, blending: NormalBlending,
    vertexShader: `
      uniform float clock;
      attribute vec3 start;
      attribute vec2 order;
      varying vec2 coord;
      varying float age, seed;
      void main() {
        age = fract(order.x + clock * .035);
        seed = 17.0 * order.x + 5.0 * order.y;
        coord = uv * 2.0 - 1.0;
        vec3 centre = start + vec3(5.5 * age * age + 2.2 * age, 7.5 * age, 1.4 * sin(2.0 * age + seed)) * order.y;
        float spin = seed + .6 * age;
        vec2 corner = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy;
        vec4 view = viewMatrix * vec4(centre, 1.0);
        view.xy += corner * (.9 + 5.2 * age) * order.y;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec2 coord;
      varying float age, seed;
      void main() {
        float ripple = .16 * sin(5.0 * coord.x + seed) * sin(4.0 * coord.y - seed) + .07 * sin(11.0 * coord.y + 2.0 * seed);
        float body = 1.0 - smoothstep(.12, .95, length(coord) + ripple);
        float alpha = .2 * body * smoothstep(0.0, .08, age) * (1.0 - age);
        gl_FragColor = vec4(mix(vec3(.47, .45, .44), vec3(.74, .68, .61), age), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  return { mesh, clock }
}

// Washing on lines above head height, in corners where it hides nobody.
export function laundry(kit: Kit) {
  const { fabric, skins } = kit
  for (const [x0, z0, x1, z1, y] of [[211, 501, 211, 528, 4.5], [188, 640, 216, 640, 4.6], [142, 630, 142, 606, 4.6]] as const) {
    const [a, b] = [new Vector3(mx(x0), y, mz(z0)), new Vector3(mx(x1), y, mz(z1))]
    const length = a.distanceTo(b)
    const way = b.clone().sub(a).normalize()
    const f = new Frame(fabric, a.x, a.z, [-way.z, way.x])
    const direction = f.right.dot(way) > 0 ? 1 : -1
    const { between, pick } = choices(x0, z0)
    const sag = (t: number) => y - .32 * t * (1 - t)
    for (let i = 0; i < 8; i++)
      fabric.rod(skins.iron, f.at(direction * length * i / 8, sag(i / 8), 0), f.at(direction * length * (i + 1) / 8, sag((i + 1) / 8), 0),
        .007, { tint: 0x4d4a45 }, 5)
    for (let u = .35; u < length - .7; u += between(.75, 1.15)) {
      const [w, h] = [between(.45, .8), between(.6, .95)]
      const tint = pick([0x9fb0bd, 0xd9d2c4, 0x7e8f9c, 0xb9a18c, 0xc8cfd2])
      const top = sag((u + w / 2) / length)
      const fold = between(0, 6)
      for (const side of [1, -1]) {
        fabric.sheet(skins.cloth, 9, 6, (column, row, p, n) => {
          const [s, t] = [column / 8, row / 5]
          const wave = (.03 + .03 * (1 - t)) * Math.sin(s * 11 + fold)
          const slope = (.03 + .03 * (1 - t)) * 11 / w * Math.cos(s * 11 + fold)
          p.copy(f.at(direction * (u + (side > 0 === direction > 0 ? s : 1 - s) * w), top - (1 - t) * h,
            side * .004 + (side > 0 === direction > 0 ? wave : Math.sin((1 - s) * 11 + fold) * (.03 + .03 * (1 - t)))))
          n.copy(f.out).addScaledVector(f.right, -slope * direction).normalize().multiplyScalar(side)
          return [s * w / .55, t * h / .55]
        }, { tint, sway: .5 })
      }
    }
  }
}

// A flat-bottomed boat with a woven roof, tied up below the wharf.
export function boats(kit: Kit) {
  const { fabric, skins } = kit
  for (const [x, z, yaw] of [[-1.9, 78.5, .06], [-2.3, 86.5, -.05]] as const) {
    const f = new Frame(fabric, x, z, [Math.cos(yaw), Math.sin(yaw)])
    const long = 5.6
    const hull = (s: number) => 1.02 * Math.max(.1, 1 - Math.abs(2 * s - 1) ** 2.6)
    const rise = (s: number) => .34 * Math.abs(2 * s - 1) ** 2.2
    const base = -1.72
    for (const inner of [false, true]) for (const side of [-1, 1]) {
      const flip = side > 0 !== inner
      fabric.sheet(skins.plank, 15, 4, (column, row, p, n) => {
        const s = flip ? column / 14 : 1 - column / 14
        const t = row / 3
        const wide = hull(s) * (.62 + .38 * t) * (inner ? .93 : 1) / 2
        p.copy(f.at((s - .5) * long, base + rise(s) + t * .56 + (inner ? .05 * (1 - t) : 0), side * wide))
        n.copy(f.out).multiplyScalar(inner ? -side : side)
        n.y += inner ? .3 : -.3
        n.normalize()
        return [s * long / 2, t * .3]
      }, { tint: inner ? 0x8d7a68 : 0x5d4f45 })
    }
    for (let i = 0; i < 9; i++) {
      const s = .06 + .88 * i / 8
      f.box(skins.board, (s - .5) * long, base + rise(s) + .19, 0, long / 9.4, .03, hull(s) * .84, { tint: 0xbba890 })
    }
    for (const shell of [1, .97]) fabric.sheet(skins.cloth, 13, 5, (column, row, p, n) => {
      const a = Math.PI * column / 12
      const u = -.95 + 1.9 * (shell === 1 ? row : 4 - row) / 4
      n.copy(f.out).multiplyScalar(Math.cos(a))
      n.y = Math.sin(a)
      p.copy(f.at(u, base + .55 + .74 * shell * Math.sin(a), .5 * shell * Math.cos(a)))
      if (shell < 1) n.negate()
      return [u / .4, a * .5 / .4]
    }, { tint: shell === 1 ? 0x7f7159 : 0x5a4d3c })
  }
}

// The well that gives the court its name.
export function well(kit: Kit, x: number, y: number, z: number) {
  const { fabric, skins } = kit
  const place = new Matrix4().makeTranslation(x, y, z)
  fabric.lathe(skins.stone, place, [[.41, 0], [.41, .1], [.41, .1], [.37, .12], [.36, .6], [.36, .6], [.41, .63], [.41, .74], [.41, .74],
    [.28, .74], [.28, .74], [.28, -.05], [0, -.05]], 8, { tint: 0xd6d8d3 })
  for (const side of [-1, 1]) fabric.box(skins.plank, x + side * .36, y + 1.25, z, .09, 1.1, .09, { tint: timber })
  fabric.box(skins.plank, x, y + 1.82, z, 1, .1, .1, { tint: timber })
  fabric.rod(skins.plank, new Vector3(x - .33, y + 1.42, z), new Vector3(x + .33, y + 1.42, z), .06, { tint: 0xbfa995 }, 10)
  fabric.rod(skins.cloth, new Vector3(x + .06, y + 1.4, z), new Vector3(x + .06, y + 1, z), .012, { tint: 0xc9b78f }, 5)
  kit.put('Bucket', x + .06, y + .7, z, .4, .5)
}
