import { ConeGeometry, Group, Mesh, PlaneGeometry, ShaderMaterial, TorusGeometry, Vector3, type BufferGeometry } from 'three'

import { Assembly } from '../../render/assembly.ts'
import { loft } from '../../render/sculpt.ts'
import { halfLength, halfWidth } from '../../simulation/court.ts'
import { boardCount } from '../../simulation/hoops.ts'
import { Random } from '../../simulation/random.ts'
import { addStand, buildLadder, buildRing, type BoardStyle } from '../boards.ts'
import { buildCrowd, row } from '../crowd.ts'
import { buildFloor, planks } from '../floor.ts'
import { ball, box, festoon, Glow, pole, slab } from '../props.ts'
import { buildSky } from '../sky.ts'
import type { Stage } from '../stage.ts'
import type { Pontoon } from './rules.ts'

const cream = 0xf4ecff
const violet = 0x5a47c8
const lime = 0xb7f04a
const pink = 0xff8fb0
const wood = 0x9a6a4c
const dark = 0x3b2a5c
const splash = [0xbfe3ff, 0xe8f6ff, 0x8fb7e8, 0xffffff]

// Height of the water below the floor, and of the quay behind above it.
const tide = -0.62
const quay = 1.05
const boards: BoardStyle = { face: 0xf6f1ff, bracket: 0x3b2a8c, rail: 0xc9bdf2, frames: [violet, 0x9ad92f, pink], mark: 'dot' }

// Radians at full lean. Little enough to play on, and less still for anyone who minds the motion.
const slope = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.022 : 0.066

function buildWater() {
  const time = { value: 0 }
  const material = new ShaderMaterial({
    uniforms: { time },
    vertexShader: `
      varying vec3 vAt;
      void main() {
        vAt = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vAt;
      uniform float time;
      void main() {
        vec2 p = vec2(vAt.x, -vAt.y);
        // Long swells crossed by short chop, drawn as thin bright lines.
        float swell = sin(p.x * 0.5 + p.y * 1.3 + time * 0.8 + sin(p.x * 0.31 - time * 0.4) * 2.0);
        float chop = sin(p.x * 1.9 + swell * 2.2 + time * 1.1) * sin(p.y * 7.5 - time * 1.6 + sin(p.x * 1.3 + time * 0.5) * 1.8);
        float far = smoothstep(-6.0, -60.0, p.y);
        vec3 color = mix(vec3(0.10, 0.10, 0.27), vec3(0.62, 0.33, 0.47), far);
        color += vec3(0.05, 0.06, 0.13) * swell;
        color = mix(color, vec3(0.98, 0.62, 0.66), smoothstep(0.7, 0.95, chop) * 0.6);
        // The lanterns on the quay stretch down across the water.
        float glow = pow(max(0.0, cos(p.x * 0.97)), 26.0) * smoothstep(-14.0, -7.0, p.y) * smoothstep(-6.0, -7.5, p.y);
        color += vec3(1.0, 0.62, 0.3) * glow * (0.55 + 0.45 * chop);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(new PlaneGeometry(260, 150).translate(0, 40, 0), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = tide
  return { mesh, time }
}

// An open boat with a stripe, seen from the side or on its way out.
function boat(town: Assembly, x: number, z: number, yaw: number, size: number, hull: number, cabin: number | null) {
  town.at(x, tide, z, yaw, size)
  town.add(loft([
    { y: -0.15, rx: 1.1, rz: 0.3 }, { y: 0.1, rx: 1.55, rz: 0.52 }, { y: 0.42, rx: 1.85, rz: 0.64 }, { y: 0.5, rx: 1.92, rz: 0.68 },
  ], 28, 3), hull)
  town.add(loft([{ y: 0.36, rx: 1.86, rz: 0.645 }, { y: 0.42, rx: 1.9, rz: 0.665 }], 28, 1), cream)
  town.add(slab, wood, { y: 0.4, w: 3.1, h: 0.06, d: 0.95 })
  if (cabin === null) {
    for (const seat of [-0.7, 0.3]) town.add(slab, cream, { x: seat, y: 0.52, w: 0.3, h: 0.06, d: 1.1 })
    return
  }
  town.add(slab, cabin, { x: -0.45, y: 0.85, w: 1.1, h: 0.9, d: 0.84 })
  town.add(slab, cream, { x: -0.45, y: 1.33, w: 1.3, h: 0.1, d: 1 })
  town.add(pole, wood, { x: 0.65, y: 1.5, w: 0.045, h: 2.3, d: 0.045 })
  town.add(pole, wood, { x: 1.15, y: 1.5, w: 0.03, h: 1.5, d: 0.03, roll: -0.9 })
}

function buildHarbour() {
  const town = new Assembly()
  const windows = new Glow()
  const random = new Random(31)

  // The quay: big blocks along the edge, paving behind.
  town.at()
  town.add(box, 0x6b5a7d, { y: quay / 2 - 1, z: -19, w: 90, h: quay + 2 - 0.02, d: 16.6 })
  for (let x = -26; x < 26; x += 1.3) town.add(slab, random.next() < 0.5 ? 0xb7a2bd : 0xa893b3, { x, y: quay - 0.06, z: -10.75, w: 1.26, h: 0.24, d: 0.7 })
  for (let i = 0; i < 9; i++) {
    const x = -18 + i * 4.5
    town.add(new TorusGeometry(0.34, 0.12, 8, 18), 0x241a35, { x, y: 0.3, z: -10.62 })
    town.add(pole, 0x241a35, { x: x + 2.2, y: quay + 0.2, z: -11, w: 0.13, h: 0.36, d: 0.13 })
    town.add(ball, 0x241a35, { x: x + 2.2, y: quay + 0.4, z: -11, w: 0.2, h: 0.1, d: 0.2 })
  }
  for (let x = -10; x < 11; x += 3.35) town.add(slab, wood, { x, y: quay + 0.36, z: -12.1, w: 2.9, h: 0.09, d: 0.42 }).add(slab, dark, { x, y: quay + 0.17, z: -12.1, w: 2.3, h: 0.32, d: 0.1 })

  // Narrow houses shoulder to shoulder, a few with someone home.
  const walls = [0xd77f9b, 0x8c79d6, 0xf0b49a, 0x6f8fc9, 0xe9d3c0, 0xb56aa6, 0x9fb6d9]
  let x = -27
  for (let i = 0; x < 27; i++) {
    const wide = random.between(2.7, 3.7)
    const tall = random.between(3.6, 5.6)
    const middle = x + wide / 2
    const z = -17.5 - random.between(0, 0.5)
    town.at(middle, quay, z)
    town.add(box, walls[i % walls.length]!, { y: tall / 2, w: wide - 0.06, h: tall, d: 3 })
    town.add(new ConeGeometry(wide * 0.72, 1.5, 4), 0x4b3764, { y: tall + 0.74, yaw: Math.PI / 4, d: 1.5 })
    town.add(slab, dark, { x: -wide * 0.2, y: 0.85, z: 1.52, w: 0.72, h: 1.7, d: 0.06 })
    town.add(slab, i % 2 ? pink : lime, { x: wide * 0.18, y: 2.1, z: 1.85, w: wide * 0.5, h: 0.06, d: 0.75, pitch: 0.32 })
    for (let floor = 0; floor * 1.35 + 2.7 < tall; floor++) {
      for (const side of [-0.24, 0.24]) {
        const y = 2.75 + floor * 1.35
        town.add(slab, cream, { x: side * wide, y, z: 1.5, w: 0.68, h: 0.86, d: 0.06 })
        if (random.next() < 0.66) windows.add(box, middle + side * wide, quay + y, z + 1.54, 0.52, 0.7, 0.03)
        else town.add(slab, 0x2c2447, { x: side * wide, y, z: 1.53, w: 0.52, h: 0.7, d: 0.04 })
      }
    }
    windows.add(box, middle + wide * 0.18, quay + 1.05, z + 1.53, wide * 0.42, 0.9, 0.03)
    x += wide
  }

  // Hills behind, then boats: some tied up along the quay and one adrift on the near side.
  town.at()
  town.add(ball, 0x5a4a86, { x: -34, y: -3, z: -70, w: 40, h: 15, d: 16 })
  town.add(ball, 0x4c4079, { x: 30, y: -3, z: -78, w: 46, h: 18, d: 16 })
  town.add(ball, 0x6c578f, { x: 4, y: -3, z: -92, w: 40, h: 12, d: 14 })
  boat(town, -8.4, -8.7, 0.06, 0.95, 0x3f6fbd, 0xffd27a)
  boat(town, -2.1, -8.9, -0.05, 0.8, pink, null)
  boat(town, 5.2, -8.75, 0.04, 1, 0x2f9f8f, cream)
  boat(town, 13.8, -7.6, 1.1, 1, 0xe2574c, null)
  boat(town, -14.6, -5.2, 1.35, 1.05, violet, cream)
  boat(town, 7.6, 8.6, 0.16, 0.8, lime, null)

  // Buoys bobbing in front.
  for (const [bx, bz, color] of [[-7.8, 7.9, 0xe2574c], [-6.7, 8.5, 0xffd27a], [1.4, 8.2, 0xe2574c]] as const) {
    town.at(bx, tide, bz)
    town.add(loft([{ y: -0.1, rx: 0.32 }, { y: 0.12, rx: 0.38 }, { y: 0.3, rx: 0.3 }, { y: 0.7, rx: 0.1 }, { y: 0.74, rx: 0.02 }], 18, 3), color)
    town.add(loft([{ y: 0.36, rx: 0.28 }, { y: 0.48, rx: 0.215 }], 18, 1), cream)
  }

  const group = new Group()
  group.add(town.build(0.85), windows.build(0xffcf7a, 1.5))
  return group
}

function buildRaft() {
  const raft = new Assembly()
  const lamps = new Glow()
  const wide = halfWidth + 0.5
  const long = halfLength + 0.5

  // A rim of heavy timber, floating on barrels.
  for (const z of [-1, 1]) raft.add(slab, wood, { y: -0.13, z: z * (halfWidth + 0.24), w: long * 2, h: 0.36, d: 0.48 })
  for (const x of [-1, 1]) raft.add(slab, wood, { x: x * (halfLength + 0.24), y: -0.13, w: 0.48, h: 0.36, d: wide * 2 })
  for (let x = -10; x <= 10; x += 2.5) {
    raft.add(pole, x % 5 ? 0x4f6fc4 : 0xd9634f, { x, y: -0.56, z: halfWidth + 0.1, w: 0.4, h: 1.7, d: 0.4, roll: Math.PI / 2 })
    for (const dx of [-0.6, 0.6]) raft.add(new TorusGeometry(0.4, 0.03, 6, 20), dark, { x: x + dx, y: -0.56, z: halfWidth + 0.1, yaw: Math.PI / 2 })
  }

  // Posts with two ropes sagging between them. The near side stays low so it never hides anyone.
  const rail = (from: readonly [number, number], to: readonly [number, number], posts: number, height: number) => {
    for (let i = 0; i <= posts; i++) {
      const t = i / posts
      const [px, pz] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
      raft.add(pole, cream, { x: px, y: height / 2, z: pz, w: 0.07, h: height, d: 0.07 })
      raft.add(ball, violet, { x: px, y: height + 0.04, z: pz, w: 0.11, h: 0.11, d: 0.11 })
      if (i === posts) break

      const next = (i + 1) / posts
      const [qx, qz] = [from[0] + (to[0] - from[0]) * next, from[1] + (to[1] - from[1]) * next]
      for (const y of [height * 0.88, height * 0.48]) raft.add(festoon([px, y, pz], [qx, y, qz], 0.09, 0).wire, 0xd9c3a0)
    }
  }
  rail([-long, -wide], [long, -wide], 10, 0.95)
  for (const end of [-1, 1]) {
    rail([end * long, -wide], [end * long, -1.6], 2, 0.95)
    rail([end * long, 1.6], [end * long, wide], 2, 0.95)
  }
  rail([-long, wide], [long, wide], 10, 0.24)

  // Paper lanterns strung between tall poles along the back.
  const papers = [pink, 0xffd27a, 0xffa36b, 0xc9b6ff]
  const shades = papers.map(() => new Glow())
  const posts = [-long, -long / 2, 0, long / 2, long]
  const wires: BufferGeometry[] = []
  for (const x of posts) raft.add(pole, dark, { x, y: 1.95, z: -wide - 0.08, w: 0.07, h: 3.9, d: 0.07 })
  let n = 0
  for (let i = 0; i + 1 < posts.length; i++) {
    const { wire, bulbs } = festoon([posts[i]!, 3.85, -wide - 0.08], [posts[i + 1]!, 3.85, -wide - 0.08], 0.55, 4)
    wires.push(wire)
    for (const [x, y, z] of bulbs) {
      shades[n % papers.length]!.add(ball, x, y - 0.24, z, 0.19, 0.22, 0.19)
      raft.add(pole, dark, { x, y: y - 0.03, z, w: 0.07, h: 0.03, d: 0.07 }).add(pole, dark, { x, y: y - 0.46, z, w: 0.06, h: 0.03, d: 0.06 })
      n++
    }
  }
  for (const wire of wires) raft.add(wire, dark)
  lamps.add(ball, -long, 4, -wide - 0.08, 0.12).add(ball, long, 4, -wide - 0.08, 0.12).add(ball, 0, 4, -wide - 0.08, 0.12)

  // Mooring rope coiled in a corner, and lifebelts on the rail.
  raft.at(-10.2, 0, wide - 0.1)
  for (let i = 0; i < 4; i++) raft.add(new TorusGeometry(0.34 - i * 0.05, 0.05, 6, 22), 0xd9c3a0, { y: 0.1 + i * 0.07, pitch: Math.PI / 2 })
  raft.at()
  for (const x of [-7.4, 7.4]) {
    for (let k = 0; k < 8; k++) raft.add(new TorusGeometry(0.34, 0.1, 10, 7, Math.PI / 4), k % 2 ? cream : 0xe2574c, { x, y: 0.52, z: -wide + 0.12, roll: k * Math.PI / 4 })
  }
  for (const end of [1, -1] as const) addStand(raft, end, dark, 12, 5)

  const group = new Group()
  group.add(raft.build(0.8), lamps.build(0xfff0c4, 4), ...shades.map((shade, i) => shade.build(papers[i]!, 1.9)))
  return group
}

// The Pontoon: a dance floor moored in the harbour, with the lanterns just lit.
export function build(): Stage {
  const group = new Group()
  // Everything that is not afloat with the players. It tips against the floor.
  const shore = new Group()
  const sky = buildSky({
    zenith: 0x1d1a4d, upper: 0x4c3a8f, lower: 0xb35c94, horizon: 0xff9a7c, ground: 0x2a2350,
    clouds: [0xffa7a0, 0x7a4f9f, 0.5], stars: true,
    lights: [{ at: new Vector3(-0.55, 0.05, -0.83), color: 0xff8a5c, focus: 10 }],
  })
  const water = buildWater()
  const random = new Random(77)
  const crowd = buildCrowd([
    ...row(random, -10.8, 11, quay + 0.08, -10.72, undefined, [0.46, 0.76]),
    ...row(random, -10.6, 10.8, quay + 0.42, -12.05, undefined, [0.62, 1.1]),
  ], [violet, lime, pink, 0xffd27a, 0x6fb7e8, 0xf4ecff, 0xd9634f])
  shore.add(water.mesh, buildHarbour(), crowd.mesh)

  const rings = Array.from({ length: boardCount * 2 }, () => buildRing(0xff6a3d))
  const floor = buildFloor({
    surface: planks(29, 30, 55), key: '#5a47c8d9', ring: '#b7f04ad9', middle: ['#b7f04ae0', '#5a47c8f0'], wash: '#c9b6ff40', line: '#fff6ee', wear: 0.2, shade: '#2a1c4a70',
  }, 0.62)
  group.add(shore, buildRaft(), floor, buildLadder(1, boards), buildLadder(-1, boards), ...rings.map(ring => ring.group))

  let lean = 0
  return {
    group, sky, crowd, rings,
    light: {
      sun: { color: 0xffcfa8, intensity: 2.5, direction: new Vector3(-0.72, 0.5, 0.42).normalize() },
      ambient: [0xd3c8ff, 0x86688a, 1.35], fog: [0xa5628f, 40, 170], environment: 0.7, exposure: 1.06,
    },
    lean: () => lean,

    update(match, clock) {
      const still = Math.sin(clock * 0.7) * 0.07 + Math.sin(clock * 0.43) * 0.05
      lean = ((match ? (match.venue as Pontoon).lean : 0) + still) * slope
      shore.rotation.z = lean
      water.time.value = clock
    },

    react(cue, _match, { particles, waves, shake }) {
      if (cue.type !== 'seesaw') return
      shake(0.13)
      waves.add(cue.x, 0, 3.2, 0xd9ccff, 0.5)
      // Water jumps up along the edge of the end that comes down.
      for (const z of [-5.6, 0, 5.6]) particles.burst({ x: -cue.x / 8 * 11.3, y: 0.1, z }, 10, splash, { size: 0.09, up: 5, out: 1.6, life: 0.8, weight: 11 })
    },
  }
}

