import { Matrix4, Mesh, Quaternion, SphereGeometry, Vector3, type BufferGeometry, type Object3D } from 'three'
import type { Fabric, Frame, Lamp, Paint } from './fabric.ts'
import type { SkinsOf } from './finishes.ts'

export const bulb = 0xffc27a
export const warm: readonly [number, number, number] = [1, .75, .5]
const up = new Vector3(0, 1, 0)
export const down = new Vector3(0, -1, 0)
const ball = new SphereGeometry(1, 12, 8)

// Quantized shapes come with the transform that restores metres.
export interface Piece {
  geometry: BufferGeometry
  scale: Matrix4
}
export type Pieces = ReadonlyMap<string, Piece>

// The packer keeps names on the node above each quantized mesh.
export function piecesOf(kit: Object3D): Pieces {
  const pieces = new Map<string, Piece>()
  kit.updateMatrixWorld()
  kit.traverse(piece => {
    if (piece instanceof Mesh) pieces.set(piece.parent!.name, { geometry: piece.geometry, scale: piece.matrixWorld })
  })
  return pieces
}

// Everything the dressing needs: a map's surfaces and the modelled props.
export class Kit<Name extends string = never> {
  readonly fabric: Fabric
  readonly skins: SkinsOf<Name>
  readonly lamps: Lamp[] = []
  private pieces: Pieces

  constructor(fabric: Fabric, skins: SkinsOf<Name>, pieces: Pieces) {
    this.fabric = fabric
    this.skins = skins
    this.pieces = pieces
  }

  piece(name: string) {
    const piece = this.pieces.get(name)
    if (!piece) throw new Error(`Unknown prop: ${name}`)
    return piece
  }

  // Stand a prop on its base, facing south before it turns.
  put(name: string, x: number, y: number, z: number, yaw = 0, scale: number | readonly [number, number, number] = 1, paint: Paint = {}) {
    const piece = this.piece(name)
    const size = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale)
    const place = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(up, yaw), size)
    this.fabric.add(this.skins.prop, piece.geometry, place.multiply(piece.scale), paint)
  }

  // The strength is the irradiance one metre straight ahead.
  shine(at: Vector3, strength: number, radius = .06, color: readonly [number, number, number] = warm, facing?: Vector3) {
    this.lamps.push({ at, radius, color: [color[0] * strength, color[1] * strength, color[2] * strength], ...(facing && { facing }) })
  }

  glow(at: Vector3, radius: number, tint = bulb, squash = 1) {
    this.fabric.add(this.skins.bulb, ball, new Matrix4().makeScale(radius, radius * squash, radius).setPosition(at), { tint, cast: false })
  }

  // An enamel shade on a chain, hung from a ceiling. It throws most of its
  // light down, so that the walls beside it do not burn out.
  pendant(x: number, ceiling: number, z: number, strength = 8, scale = .62, color = warm) {
    this.put('Pendant', x, ceiling - 1.36 * scale, z, x * 2.3, scale, { cast: false })
    const at = new Vector3(x, ceiling - 1.27 * scale, z)
    this.glow(at, .045 + .05 * scale)
    this.shine(at.clone().setY(at.y - .1), strength, .1, color, down)
    this.shine(at.clone().setY(at.y - .12), strength * .25, .08, color)
  }

  // A caged lamp on a wall. It lights the street and leaves only a faint pool
  // on the wall behind it.
  sconce(f: Frame, u: number, y: number, strength = 5) {
    const p = f.at(u, y, .1)
    this.put('Bulkhead', p.x, p.y - .16, p.z, f.yaw, .75, { cast: false })
    f.box(this.skins.iron, u, y + .22, .06, .05, .3, .04, { tint: 0x55534e, cast: false })
    this.glow(f.at(u, y + .01, .12), .07, bulb, 1.4)
    this.shine(f.at(u, y - .02, .3), strength, .07, warm, f.out.clone().addScaledVector(up, -.5).normalize())
    this.shine(f.at(u, y - .02, .34), .13, .07)
  }
}
