import { Euler, MathUtils, Matrix4, Quaternion, SkinnedMesh, Vector3 } from 'three'
import { loadModel } from '../../test/model.ts'

export const digits = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const
export type Digit = typeof digits[number]
type Joint = `${Digit}${1 | 2 | 3}`
export const joints = digits.flatMap(digit => ([1, 2, 3] as const).map(number =>
  ({ name: `${digit}${number}` as Joint, digit, thumb: digit === 'Thumb', root: number === 1 })))

interface Vertex {
  place: Vector3
  // The bone that moves it most, by what share, and whether it faces the palm.
  part: string
  share: number
  palmar: number
  // Its place in the frame of each bone, and how much that counts.
  bones: { bone: number, weight: number, local: Vector3 }[]
}

// The glove of the right hand in metres from its wrist. It bends as in the game,
// see src/render/hands/arms.ts.
export async function loadGlove() {
  const arms = await loadModel('arms.glb')
  arms.updateMatrixWorld(true)
  const glove = arms.getObjectByName('Glove')!.getObjectsByProperty('isSkinnedMesh', true)[0]
  if (!(glove instanceof SkinnedMesh)) throw new Error('The arms have no glove')
  const { skeleton: { bones, boneInverses }, geometry: { attributes: { position, normal, skinIndex, skinWeight } } } = glove
  const names = bones.map(({ name }) => name), matrices = names.map(() => new Matrix4())
  const chain = joints.map(joint => {
    const bone = names.indexOf(joint.name), { quaternion, position } = bones[bone]!
    return { ...joint, bone, parent: names.indexOf(bones[bone]!.parent!.name), rest: quaternion.clone(), at: position.clone() }
  })

  const vertices: Vertex[] = Array.from({ length: position!.count }, (_, i) => {
    const place = new Vector3().fromBufferAttribute(position!, i).applyMatrix4(glove.bindMatrix)
    const used = [0, 1, 2, 3].map(k => ({ bone: skinIndex!.getComponent(i, k), weight: skinWeight!.getComponent(i, k) }))
      .filter(({ weight }) => weight > .01)
    const sum = used.reduce((total, { weight }) => total + weight, 0)
    const moved = used.map(b => ({ bone: b.bone, weight: b.weight / sum, local: place.clone().applyMatrix4(boneInverses[b.bone]!) }))
      .sort((a, b) => b.weight - a.weight), [first] = moved
    const back = new Vector3(0, 1, 0).transformDirection(boneInverses[first!.bone]!.clone().invert())
    const palmar = -new Vector3().fromBufferAttribute(normal!, i).dot(back)
    return { place, part: names[first!.bone]!, share: first!.weight, bones: moved, palmar }
  })

  const turn = new Quaternion(), bend = new Quaternion(), angles = new Euler(), one = new Vector3(1, 1, 1), part = new Vector3()
  const middles = new Map(digits.map(digit => {
    const pad = vertices.filter(v => v.part === `${digit}3` && v.share > .5 && v.palmar > .6)
    return [digit, pad.reduce((sum, v) => sum.add(v.bones[0]!.local), new Vector3()).divideScalar(pad.length)]
  }))
  return {
    vertices,
    // Takes the bends in the order of a hold, in degrees.
    pose(bends: ArrayLike<number>) {
      let i = 0
      for (const { bone, parent, rest, at, root, thumb } of chain) {
        const spread = root ? bends[i++]! : 0, twist = root && thumb ? bends[i++]! : 0
        bend.setFromEuler(angles.set(-bends[i++]! * MathUtils.DEG2RAD, spread * MathUtils.DEG2RAD, twist * MathUtils.DEG2RAD, 'YXZ'))
        matrices[bone]!.compose(at, turn.copy(rest).multiply(bend), one)
        if (!root) matrices[bone]!.premultiply(matrices[parent]!)
      }
    },
    // Where a vertex or the middle of a finger pad is then, in millimetres.
    locate({ bones }: Vertex, out: Vector3) {
      out.set(0, 0, 0)
      for (const { bone, weight, local } of bones) out.addScaledVector(part.copy(local).applyMatrix4(matrices[bone]!), weight * 1000)
      return out
    },
    pad(digit: Digit, out: Vector3) {
      return out.copy(middles.get(digit)!).applyMatrix4(matrices[names.indexOf(`${digit}3`)]!).multiplyScalar(1000)
    },
  }
}
export type Glove = Awaited<ReturnType<typeof loadGlove>>
