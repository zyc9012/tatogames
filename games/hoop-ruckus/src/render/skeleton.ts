import { Bone, Skeleton, type WebGLRenderer } from 'three'

// Bone indices. Left is +x, because figures face +z.
export const bone = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10,
  legL: 11, shinL: 12, footL: 13, legR: 14, shinR: 15, footR: 16,
  eyes: 17, browL: 18, browR: 19, mouth: 20, hair: 21,
} as const
export type BoneName = keyof typeof bone
export const boneNames = Object.keys(bone) as BoneName[]

// Joint heights as shares of the player's height, standing with arms down.
export const level = {
  hips: 0.47, spine: 0.5, chest: 0.6, neck: 0.765, head: 0.785,
  shoulder: 0.728, elbow: 0.572, wrist: 0.422, leg: 0.46, knee: 0.255, ankle: 0.055,
}

export interface Build {
  height: number
  // Widths relative to an average build.
  bulk: number
  limb: number
  // Head height in metres, from chin to crown.
  skull: number
}

// Shoulder and hip offsets from the middle, in metres.
export const shoulderX = ({ height, bulk }: Build) => (0.03 + 0.078 * bulk) * height
export const hipX = ({ height, bulk }: Build) => 0.05 * height * (0.4 + 0.6 * bulk)

const parents: Record<BoneName, BoneName | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
  legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR',
  eyes: 'head', browL: 'head', browR: 'head', mouth: 'head', hair: 'head',
}

// Where each joint sits in the rest pose, in metres from the point between the feet.
export function joints(build: Build): Record<BoneName, [number, number, number]> {
  const { height, skull } = build
  const arm = shoulderX(build)
  const leg = hipX(build)
  const up = (share: number) => share * height
  const face = (x: number, y: number, z: number): [number, number, number] =>
    [x * skull, up(level.neck) + y * skull, z * skull]

  return {
    hips: [0, up(level.hips), 0], spine: [0, up(level.spine), 0], chest: [0, up(level.chest), 0],
    neck: [0, up(level.neck), 0], head: [0, up(level.head), 0],
    armL: [arm, up(level.shoulder), 0], foreL: [arm, up(level.elbow), 0], handL: [arm, up(level.wrist), 0],
    armR: [-arm, up(level.shoulder), 0], foreR: [-arm, up(level.elbow), 0], handR: [-arm, up(level.wrist), 0],
    legL: [leg, up(level.leg), 0], shinL: [leg, up(level.knee), 0], footL: [leg, up(level.ankle), 0],
    legR: [-leg, up(level.leg), 0], shinR: [-leg, up(level.knee), 0], footR: [-leg, up(level.ankle), 0],
    eyes: face(0, 0.5, 0.4), browL: face(0.17, 0.68, 0.4), browR: face(-0.17, 0.68, 0.4),
    mouth: face(0, 0.235, 0.36), hair: face(0, 0.8, 0),
  }
}

export type Bones = Record<BoneName, Bone>

// Three.js sends every bone to the graphics card again for each pass over the scene, and doing
// that in the middle of a pass makes the card put the half-made picture away and fetch it back.
// These bones are only sent when asked, before the first pass.
export class Joints extends Skeleton {
  override update() {}

  send(renderer: WebGLRenderer) {
    if (!this.boneTexture) this.computeBoneTexture()
    super.update()
    renderer.initTexture(this.boneTexture!)
  }
}

export function buildSkeleton(build: Build) {
  const at = joints(build)
  const list = boneNames.map(name => {
    const joint = new Bone()
    joint.name = name
    return joint
  })
  const bones = Object.fromEntries(boneNames.map((name, i) => [name, list[i]!])) as Bones

  for (const name of boneNames) {
    const parent = parents[name]
    const [x, y, z] = at[name]
    const [px, py, pz] = parent ? at[parent] : [0, 0, 0]
    bones[name].position.set(x - px, y - py, z - pz)
    if (parent) bones[parent].add(bones[name])
  }

  bones.hips.updateMatrixWorld(true)
  return { bones, skeleton: new Joints(list) }
}
