import { MathUtils, Vector3, type Object3D } from 'three'
import { boltEject, boltLock } from '../simulation/firearm.ts'

// Metres in the gun's grip frame. The soldiers move the firing hand from the
// grip to the handle, then follow its rotation and rearward travel.
const grip = new Vector3(.002, -.102, .049)
export const handle = new Vector3(.061, -.034, -.013)

// Returns how far the hand is on its way from the grip to the bolt.
export function cycleBolt(bolt: Object3D, progress: number, hand?: Vector3) {
  const ease = (a: number, b: number) => MathUtils.smoothstep(progress, a, b)
  const reach = ease(.15, .32) - ease(boltLock, .91)
  const lift = ease(.32, .41) - ease(.68, boltLock)
  const pull = ease(.41, boltEject + .05) - ease(.56, .68)
  bolt.rotation.z = .95 * lift
  bolt.position.z = .098 * pull
  if (hand) {
    hand.copy(handle).applyQuaternion(bolt.quaternion).add(bolt.position).sub(grip).multiplyScalar(reach)
    hand.x += .035 * Math.sin(reach * Math.PI)
  }
  return reach
}
