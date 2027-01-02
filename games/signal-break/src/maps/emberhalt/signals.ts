import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  MeshStandardMaterial, Shape, ShapeGeometry, Vector3, type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { turned, type Kit } from './details.ts'
import { lattice, masts } from './landmarks/bridges.ts'
import { posts } from './layout.ts'
import { m } from './plan.ts'

// Raised arms clear the line. Once the disruptor is armed they all fall to
// danger, so that one glance at any mast tells whether it is running.
interface Semaphore { x: number, y: number, z: number, high: number, yaw: number, arms: number }

const signals: readonly Semaphore[] = [
  // Above mid, looking down the station street and back to the goods yard.
  ...masts.map(mast => ({ ...mast, yaw: 0, arms: 1 })),
  // Beside the lake, and on the roofs by the two gates of the yard with the signal box.
  { ...posts[0]!, yaw: -Math.PI / 2, arms: 2 }, { ...posts[1]!, yaw: -Math.PI / 2, arms: 1 }, { ...posts[2]!, yaw: Math.PI, arms: 2 },
  { x: m(198), y: 8.45, z: m(146), high: 3.9, yaw: -Math.PI / 2, arms: 1 },
  { x: m(155), y: 9.1, z: m(282), high: 4.2, yaw: Math.PI, arms: 1 },
]

export function signalMasts(kit: Kit) {
  const { fabric, skins } = kit
  for (const { x, y, z, high, arms, yaw } of signals) {
    if (!masts.some(mast => mast.x === x)) lattice(kit, x, y, z, high, .2)
    // A red finial, and the rod that works each arm from below.
    const place = turned(new Vector3(x, y, z), yaw), at = (h: number) => new Vector3(-.16, h, .05).applyMatrix4(place)
    fabric.lathe(skins.steel, turned(new Vector3(x, y + high, z), 0),
      [[.07, 0], [.1, .08], [.04, .2], [.07, .3], [.03, .4], [0, .52]], 10, { tint: 0xa03a2a })
    for (let i = 0; i < arms; i++) fabric.rod(skins.iron, at(.1), at(high - .55 - 1.3 * i), .009, { tint: 0x2a2e2c, cast: false }, 4)
  }
}

// One arm with its pivot at the origin. It points to the left, seen from the
// front, and its front is at +Z.
function arm() {
  const shade = new Color(), parts: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, tint: number) => {
    const part = geometry.toNonIndexed(), { count } = part.getAttribute('position')
    part.deleteAttribute('uv')
    shade.setHex(tint)
    part.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => shade.toArray()).flat(), 3))
    parts.push(part)
  }
  const box = (x: number, w: number, h: number, z: number, d: number, tint: number) =>
    add(new BoxGeometry(w, h, d).translate(x, 0, z), tint)
  box(-.74, 1.3, .27, .012, .012, 0xb23623)
  box(-1.16, .14, .274, .0145, .017, 0xe9e4d6)
  box(-.74, 1.3, .27, -.002, .012, 0xe2ddcf)
  box(-1.16, .14, .274, -.0045, .017, 0x232625)
  // The plate with the two glasses on the other side of the pivot.
  const plate = new Shape().moveTo(-.1, -.13).lineTo(.2, -.38).lineTo(.44, -.16).lineTo(.34, .15).lineTo(-.1, .13)
  add(new ShapeGeometry(plate).translate(0, 0, .018), 0x2b302e)
  add(new ShapeGeometry(plate).rotateY(Math.PI).scale(-1, 1, 1).translate(0, 0, -.008), 0x2b302e)
  add(new CylinderGeometry(.05, .05, .07, 10).rotateX(Math.PI / 2), 0x8f7744)
  return mergeGeometries(parts)
}

const raised = .78
const settled = 9
// Seconds after the alarm. An arm drops freely, hits its stop and rocks twice.
export function fall(time: number) {
  if (time <= 0) return raised
  const t = time / .42
  return t < 1 ? raised * (1 - t * t) : .11 * Math.exp(-2.4 * (t - 1)) * Math.abs(Math.sin(Math.PI * (t - 1) * 1.15))
}

const green = new Color(0x2fbf7a), red = new Color(0xff2a14)

export function semaphores() {
  const places = signals.flatMap(({ x, y, z, high, yaw, arms }, k) => Array.from({ length: arms }, (_, i) => ({
    pivot: turned(new Vector3(x, y + high - .5 - 1.3 * i, z), yaw).multiply(new Matrix4().makeTranslation(0, 0, .14)),
    delay: .07 * k + .12 * i,
  })))
  const arms = new InstancedMesh(arm(), new MeshStandardMaterial({ vertexColors: true, roughness: .5, side: DoubleSide }), places.length)
  const lamps = new InstancedMesh(new CylinderGeometry(.058, .058, .05, 12).rotateX(Math.PI / 2), new MeshBasicMaterial(), places.length)
  const place = new Matrix4(), tilt = new Matrix4()
  let last = NaN

  // `armed` is the time at which the disruptor was armed. Nothing moves before.
  // With reduced motion the arms are down at once.
  function set(time: number, armed?: number, reduced = false) {
    const since = armed === undefined ? -1 : reduced ? settled : Math.min(time - armed, settled)
    if (since === last) return
    last = since
    for (const [i, { pivot, delay }] of places.entries()) {
      lamps.setMatrixAt(i, place.multiplyMatrices(pivot, tilt.makeTranslation(.22, -.14, -.03)))
      lamps.setColorAt(i, since > delay + .3 ? red : green)
      // Raising the arm turns it up on the left.
      arms.setMatrixAt(i, place.multiplyMatrices(pivot, tilt.makeRotationZ(-fall(since - delay))))
    }
    arms.instanceMatrix.needsUpdate = lamps.instanceMatrix.needsUpdate = true
    lamps.instanceColor!.needsUpdate = true
  }
  set(0)
  for (const mesh of [arms, lamps]) {
    mesh.computeBoundingSphere()
    mesh.receiveShadow = false
  }
  return { group: new Group().add(arms, lamps), set }
}
