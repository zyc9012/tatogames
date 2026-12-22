import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

import type { Race } from './race.ts'
import { box, cone, drum, Shapes } from './shapes.ts'

const rubber = 0x19182a
const frame = 0x293452
const red = 0xff3822
const orange = 0xff721e
const yellow = 0xffc229
const white = 0xfff8dc
const blue = 0x0078ee
const aqua = 0x00e4ee
const silver = 0xc2dcf4

const round = new RoundedBoxGeometry(1, 1, 1, 2, 0.17)
const sphere = new SphereGeometry(1, 24, 16)
const tyre = new CylinderGeometry(1, 1, 1, 24)
const ring = new TorusGeometry(1, 0.12, 8, 28)
const halfTurn = Math.PI / 2
export const rearWheel = { x: 1.015, z: 0.94, width: 0.535 }

function driver(p: Shapes) {
  p.draw(round, rubber, 0, 0.96, 0.41, 0.93, 0.93, 0.25, 0.18)
  p.draw(sphere, blue, 0, 1.03, 0.1, 0.46, 0.52, 0.43)
  p.draw(ring, rubber, 0, 1.11, -0.55, 0.33, 0.33, 0.33, 0.52)
  p.draw(drum, yellow, 0, 1.11, -0.55, 0.105, 0.12, 0.105, -1.05)

  for (const side of [-1, 1]) {
    p.draw(round, blue, side * 0.4, 1.025, -0.203, 0.24, 0.25, 0.55, 0.16, -side * 0.16)
    p.draw(sphere, white, side * 0.327, 1.105, -0.55, 0.155, 0.16, 0.17)
  }
}

function helmet() {
  const p = new Shapes()

  // Helmet shell, centre stripe and padded visor surround.
  p.draw(sphere, 0x074597, 0, 1.82, 0.1, 0.666, 0.686, 0.69)
  p.draw(sphere, blue, 0, 1.88, 0.1, 0.67, 0.67, 0.688)
  p.draw(sphere, white, 0, 1.875, 0.1, 0.26, 0.688, 0.708)
  p.draw(sphere, orange, 0, 1.875, 0.1, 0.13, 0.696, 0.715)
  p.draw(sphere, rubber, 0, 1.805, -0.21, 0.64, 0.485, 0.51)
  p.draw(sphere, 0xffd25a, 0, 1.811, -0.289, 0.566, 0.387, 0.479)
  p.draw(round, aqua, 0, 2.145, -0.48, 1.08, 0.09, 0.6, 0.07)

  for (const side of [-1, 1]) {
    p.draw(sphere, rubber, side * 0.214, 1.83, -0.716, 0.063, 0.113, 0.045)
    p.draw(sphere, white, side * 0.214 - 0.014, 1.875, -0.753, 0.019, 0.026, 0.014)
    p.draw(sphere, 0xff8655, side * 0.336, 1.714, -0.646, 0.096, 0.052, 0.041, 0, -side * 0.55)
    p.draw(round, rubber, side * 0.048, 1.672, -0.735, 0.135, 0.037, 0.04, 0, 0, side * 0.41)

    p.draw(drum, frame, side * 0.63, 1.79, 0.09, 0.28, 0.148, 0.28, 0, 0, halfTurn)
    p.draw(drum, yellow, side * 0.716, 1.79, 0.09, 0.218, 0.056, 0.218, 0, 0, halfTurn)
    p.draw(drum, white, side * 0.75, 1.79, 0.09, 0.104, 0.052, 0.104, 0, 0, halfTurn)
  }

  // Winged badge on the back of the helmet, visible from the chase camera.
  p.draw(drum, frame, 0, 1.85, 0.793, 0.238, 0.05, 0.238, halfTurn)
  p.draw(drum, yellow, 0, 1.85, 0.827, 0.192, 0.035, 0.192, halfTurn)

  for (const side of [-1, 1]) {
    p.draw(round, white, side * 0.275, 1.85, 0.734, 0.35, 0.091, 0.056, 0, side * 0.42, side * 0.22)
    p.draw(round, white, side * 0.25, 1.748, 0.738, 0.225, 0.057, 0.05, 0, side * 0.42, side * 0.22)
    p.draw(box, red, side * 0.047, 1.862, 0.853, 0.07, 0.158, 0.026, 0, 0, side * 0.63)
  }

  const head = p.build()
  head.pivot = new Vector3(0, 1.32, 0.18)
  return head
}

export function poseDriver(head: Group, race?: Race) {
  // The driver faces -Z. Boost holds the head back even at the speed limit.
  if (race?.boost) head.rotation.set(0.39, 0, 0)
  else head.rotation.set(0, 0, race ? -race.turnEffect * 0.54 : 0)
}

function wheels(p: Shapes) {
  for (const side of [-1, 1]) {
    for (const front of [false, true]) {
      const x = side * (front ? 0.951 : rearWheel.x)
      const z = front ? -0.94 : rearWheel.z
      const r = front ? 0.363 : 0.41
      const width = front ? 0.427 : rearWheel.width
      const hub = x + side * width / 2

      p.draw(tyre, 0x101222, x, r, z, r * 0.95, width, r * 0.95, 0, 0, halfTurn)
      p.draw(tyre, rubber, x, r, z, r, width * 0.88, r, 0, 0, halfTurn)

      for (const stripe of [-1, 1]) {
        p.draw(tyre, 0x0e0e18, x + stripe * width * 0.21, r, z, r + 0.003, 0.026, r + 0.003, 0, 0, halfTurn)
      }

      p.draw(tyre, yellow, hub, r, z, r * 0.68, 0.04, r * 0.68, 0, 0, halfTurn)
      p.draw(tyre, frame, hub + side * 0.025, r, z, r * 0.52, 0.032, r * 0.52, 0, 0, halfTurn)
      p.draw(drum, silver, hub + side * 0.057, r, z, r * 0.26, 0.068, r * 0.26, 0, 0, halfTurn)
    }
  }
}

export function buildKart() {
  const p = new Shapes()
  p.draw(round, frame, 0, 0.36, 0, 1.85, 0.28, 3.13)
  p.draw(round, red, 0, 0.58, 0, 1.54, 0.47, 2.89)
  p.draw(round, orange, 0, 0.63, -1.02, 1.14, 0.58, 1.21, 0.27)
  p.draw(round, white, 0, 0.65, -1.02, 0.38, 0.581, 1.22, 0.27)
  p.draw(round, red, 0, 0.45, -1.475, 2.27, 0.358, 0.47)
  p.draw(round, rubber, 0, 0.29, -1.523, 2.31, 0.113, 0.43)
  p.draw(round, frame, 0, 0.45, -1.685, 0.88, 0.18, 0.09)
  p.draw(drum, yellow, 0, 0.925, -1.089, 0.163, 0.065, 0.163, 0.27)

  for (const side of [-1, 1]) {
    p.draw(round, white, side * 0.795, 0.481, -1.697, 0.4, 0.121, 0.081, 0, 0, side * 0.1)
    p.draw(round, orange, side * 0.946, 0.583, 0, 0.49, 0.426, 0.94)
    p.draw(round, red, side * 1.05, 0.42, 0, 0.33, 0.21, 1.04)
    p.draw(box, white, side * 1.197, 0.608, 0, 0.02, 0.25, 0.149, 0.4)

    p.draw(box, frame, side * 0.549, 0.941, 1.07, 0.115, 0.69, 0.17, 0.34)
    p.draw(round, red, side * 1.067, 1.28, 1.2, 0.133, 0.334, 0.683, -0.09)
    p.draw(round, red, side * 0.48, 0.783, 1.318, 0.373, 0.198, 0.47)
    p.draw(round, 0xff9969, side * 0.48, 0.784, 1.56, 0.297, 0.107, 0.04)
    p.draw(drum, frame, side * 0.48, 0.46, 1.58, 0.211, 0.36, 0.211, halfTurn)
    p.draw(drum, silver, side * 0.48, 0.46, 1.717, 0.225, 0.105, 0.225, halfTurn)
    p.draw(drum, rubber, side * 0.48, 0.46, 1.78, 0.171, 0.042, 0.171, halfTurn)
    p.draw(drum, orange, side * 0.48, 0.46, 1.808, 0.093, 0.021, 0.093, halfTurn)
  }

  p.draw(round, rubber, 0, 0.601, 1.479, 0.57, 0.486, 0.319)
  for (let i = 0; i < 4; i++) p.draw(box, silver, 0, 0.47 + i * 0.087, 1.645, 0.424, 0.04, 0.04)

  p.draw(round, red, 0, 1.288, 1.216, 2.12, 0.177, 0.525, -0.105)
  p.draw(round, white, 0, 1.288, 1.216, 0.43, 0.192, 0.548, -0.105)
  p.draw(round, orange, 0, 1.288, 1.216, 0.153, 0.201, 0.556, -0.105)

  driver(p)
  wheels(p)

  const body = p.build()
  const head = helmet()
  body.add(head)
  return { body, head }
}

export function exhaust() {
  const jets = new Group()

  for (const side of [-1, 1]) {
    for (const [color, radius, length] of [[aqua, 0.196, 2.3], [white, 0.143, 1.5]] as const) {
      const material = new MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false })
      const flame = new Mesh(cone, material)
      flame.scale.set(radius, length, radius)
      flame.rotation.x = halfTurn
      flame.position.set(side * 0.48, 0.46, length / 2)
      jets.add(flame)
    }
  }

  jets.position.z = 1.81
  return jets
}
