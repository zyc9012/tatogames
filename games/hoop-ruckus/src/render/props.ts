import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, TorusGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

import type { Match } from '../simulation/match.ts'
import type { Prop, PropKind } from '../simulation/props.ts'
import { Assembly } from './assembly.ts'
import { blob, sweep } from './sculpt.ts'

const box = new BoxGeometry()
const slab = new RoundedBoxGeometry(1, 1, 1, 2, 0.12)
const pole = new CylinderGeometry(1, 1, 1, 16)
const ball = new SphereGeometry(1, 18, 12)

const cream = 0xfff4dc
const pink = 0xff8fae
const steel = 0xc9d6dc
const dark = 0x2b2438

// Every model faces +z, like the players.
const models: Record<PropKind, () => Mesh> = {
  // A flamingo with a hole in the middle, lying in the xz plane.
  ring() {
    const ring = new Assembly()
    for (let i = 0; i < 10; i++) ring.add(new TorusGeometry(0.43, 0.13, 12, 6, Math.PI / 5), i % 2 ? pink : 0xffb3c6, { pitch: Math.PI / 2, roll: i * Math.PI / 5 })
    ring.add(sweep([[0, 0.06, 0.46], [0, 0.34, 0.6], [0, 0.6, 0.52], [0, 0.66, 0.36]], [0.085, 0.07, 0.065, 0.07], 1, 10, 6), pink)
    ring.add(blob(0.1, 0.095, 0.115), pink, { y: 0.66, z: 0.36 })
    ring.add(sweep([[0, 0.65, 0.28], [0, 0.62, 0.18], [0, 0.54, 0.14]], [0.055, 0.045, 0.012], 0.8, 8, 4), 0xffd66b).add(ball, dark, { y: 0.545, z: 0.14, w: 0.026, h: 0.03, d: 0.026 })
    for (const side of [-1, 1]) {
      ring.add(ball, dark, { x: side * 0.085, y: 0.69, z: 0.33, w: 0.016, h: 0.02, d: 0.018 })
      ring.add(blob(0.09, 0.16, 0.2), 0xff6f96, { x: side * 0.46, y: 0.1, z: -0.12, roll: side * -0.5 })
    }
    ring.add(new ConeGeometry(0.1, 0.24, 10), 0xff6f96, { y: 0.14, z: -0.56, pitch: -0.9 })
    return ring.build(0.35)
  },

  // Open, with its pole straight down. The origin is where the canopy meets a rim.
  parasol() {
    const shade = new Assembly()
    for (let i = 0; i < 8; i++) {
      const color = i % 2 ? cream : 0x35b0a7
      shade.add(new ConeGeometry(0.68, 0.34, 3, 1, true, i * Math.PI / 4, Math.PI / 4), color, { y: 0.17 })
      shade.add(new ConeGeometry(0.67, 0.33, 3, 1, true, i * Math.PI / 4, Math.PI / 4).scale(-1, 1, 1), 0xd8c9a6, { y: 0.155 })
      shade.add(ball, color, { x: Math.sin((i + 0.5) * Math.PI / 4) * 0.63, y: -0.01, z: Math.cos((i + 0.5) * Math.PI / 4) * 0.63, w: 0.07, h: 0.045, d: 0.07 })
    }
    shade.add(pole, 0xb98350, { y: -0.32, w: 0.026, h: 1.24, d: 0.026 }).add(ball, 0xffc94a, { y: 0.37, w: 0.05, h: 0.06, d: 0.05 })
    shade.add(new ConeGeometry(0.03, 0.14, 10), steel, { y: -1, roll: Math.PI })
    return shade.build(0.7)
  },

  // Striped tubes and a pillow at the far end.
  airbed() {
    const bed = new Assembly()
    for (let i = 0; i < 6; i++) {
      bed.add(new CylinderGeometry(0.085, 0.085, 1.45, 12), i % 2 ? cream : 0x3f97d4, { x: -0.375 + i * 0.15, z: 0.12, pitch: Math.PI / 2 })
      for (const end of [-0.605, 0.845]) bed.add(ball, i % 2 ? cream : 0x3f97d4, { x: -0.375 + i * 0.15, z: end, w: 0.085, h: 0.085, d: 0.06 })
    }
    bed.add(slab, 0xffc94a, { y: 0.05, z: -0.78, w: 0.88, h: 0.2, d: 0.32 }).add(pole, 0xe2574c, { x: 0.43, y: 0.1, z: -0.86, w: 0.022, h: 0.06, d: 0.022 })
    return bed.build(0.35)
  },

  // A box on three wheels with a step and a bar behind it. The origin is on the floor under the box.
  trolley() {
    const cart = new Assembly()
    cart.add(slab, cream, { y: 0.55, z: 0.06, w: 0.74, h: 0.54, d: 0.86 }).add(slab, 0x8fd8c8, { y: 0.31, z: 0.06, w: 0.78, h: 0.1, d: 0.9 }).add(slab, 0x8fd8c8, { y: 0.84, z: 0.06, w: 0.8, h: 0.07, d: 0.92 })
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) cart.add(box, [pink, 0xffd66b, 0x8fd8c8, 0xb79af0][i]!, { x: side * 0.372, y: 0.56, z: -0.2 + i * 0.17, w: 0.012, h: 0.42, d: 0.085 })
      cart.add(new TorusGeometry(0.2, 0.05, 8, 22), dark, { x: side * 0.41, y: 0.25, z: 0.3, yaw: Math.PI / 2 }).add(pole, 0xffd66b, { x: side * 0.41, y: 0.25, z: 0.3, w: 0.13, h: 0.05, d: 0.13, roll: Math.PI / 2 })
      cart.add(sweep([[side * 0.3, 0.3, -0.42], [side * 0.3, 0.74, -0.5], [side * 0.26, 1.02, -0.44]], [0.022, 0.022, 0.022], 1, 7, 5), steel)
    }
    cart.add(pole, steel, { y: 1.02, z: -0.44, w: 0.026, h: 0.62, d: 0.026, roll: Math.PI / 2 })
    for (const side of [-1, 1]) cart.add(pole, 0xe2574c, { x: side * 0.27, y: 1.02, z: -0.44, w: 0.036, h: 0.14, d: 0.036, roll: Math.PI / 2 })
    cart.add(slab, 0xb98350, { y: 0.18, z: -0.62, w: 0.5, h: 0.05, d: 0.42 }).add(new TorusGeometry(0.11, 0.04, 8, 18), dark, { y: 0.14, z: -0.8, yaw: Math.PI / 2 })

    // Two scoops too big for their cone, standing up at the front.
    cart.add(new ConeGeometry(0.17, 0.42, 16), 0xe0a860, { y: 1.08, z: 0.26, pitch: Math.PI })
    for (let i = 0; i < 6; i++) cart.add(new TorusGeometry(0.155 - i * 0.022, 0.007, 5, 16), 0xb97c3a, { y: 1.24 - i * 0.055, z: 0.26, pitch: Math.PI / 2 })
    cart.add(blob(0.2, 0.17, 0.2, 11, 18), pink, { x: -0.04, y: 1.36, z: 0.26 }).add(blob(0.16, 0.145, 0.16, 11, 18), cream, { x: 0.04, y: 1.57, z: 0.26 })
    cart.add(ball, 0xe2453c, { x: 0.05, y: 1.72, z: 0.27, w: 0.055, h: 0.055, d: 0.055 })
    cart.add(ball, 0xffc94a, { x: 0.18, y: 1.1, z: -0.4, w: 0.055, h: 0.04, d: 0.055 })
    return cart.build(0.5)
  },
}

// Points out something that can be picked up.
function buildCue() {
  const mesh = new Mesh(new ConeGeometry(0.12, 0.2, 4), new MeshBasicMaterial({ color: 0xffb3c6 }))
  mesh.rotation.x = Math.PI
  return mesh
}

interface Shown { mesh: Mesh; cue: Mesh; spin: number; lay: number; tilt: number }

// Draws whatever the crowd has thrown in. Models are built the first time they turn up.
export class PropView {
  readonly group = new Group()
  private shown = new Map<PropKind, Shown>()

  private model(kind: PropKind) {
    const known = this.shown.get(kind)
    if (known) return known
    const made = { mesh: models[kind](), cue: buildCue(), spin: 0, lay: 0, tilt: 0 }
    this.group.add(made.mesh, made.cue)
    this.shown.set(kind, made)
    return made
  }

  update(match: Match, clock: number, dt: number, still: boolean) {
    this.hide()
    for (const prop of match.props.list) this.place(prop, clock, dt, still)
  }

  private place(prop: Prop, clock: number, dt: number, still: boolean) {
    const shown = this.model(prop.kind)
    const { mesh, cue } = shown
    const { state, kind, owner } = prop
    mesh.visible = true
    mesh.position.set(prop.x, prop.y, prop.z)

    const flying = state === 'flying'
    shown.spin = flying ? shown.spin + dt * 11 : 0
    const ease = 1 - Math.exp(-14 * dt)
    shown.tilt += ((state === 'held' && kind === 'airbed' ? 1 : 0) - shown.tilt) * ease

    if (kind === 'parasol') {
      // Upright in a hoop or over a shoulder, and on its side once it lies down.
      shown.lay += ((state === 'lying' ? 1 : 0) - shown.lay) * ease
      mesh.rotation.set(flying ? shown.spin : shown.lay * 1.95 + (state === 'held' ? -0.5 : 0), prop.yaw, 0, 'YXZ')
      if (state === 'held') {
        // High enough to clear the tallest hat, and tipped back a little.
        mesh.position.y = owner!.y + owner!.traits.height * 1.16 + 0.12
        mesh.rotation.x = -0.22
      }
      if (state === 'stuck') {
        mesh.position.y += 0.04
        mesh.rotation.set(0.06 * Math.sin(clock * 3), clock * 0.4, 0, 'YXZ')
      } else if (state !== 'held') mesh.position.y += 0.3 * shown.lay
    } else if (kind === 'airbed') {
      mesh.rotation.set(-1.35 * shown.tilt, prop.yaw + shown.spin, 0, 'YXZ')
      if (state === 'held') mesh.position.y += 0.2
    } else if (kind === 'ring') {
      mesh.rotation.set(state === 'worn' ? 0.08 * Math.sin(clock * 17) : state === 'held' ? 0.9 : 0, prop.yaw + shown.spin, 0, 'YXZ')
      if (state === 'worn') mesh.scale.setScalar(0.86 + 0.12 * owner!.traits.height / 1.9)
      else mesh.scale.setScalar(1)
    } else mesh.rotation.set(flying ? 0.4 * Math.sin(shown.spin) : 0, prop.yaw, 0, 'YXZ')

    cue.visible = prop.still
    const high = kind === 'trolley' ? 2.05 : kind === 'ring' ? 1.1 : 0.85
    cue.position.set(prop.x, high + (still ? 0 : 0.07 * Math.sin(clock * 6)), prop.z)
  }

  hide() {
    for (const child of this.group.children) child.visible = false
  }
}
