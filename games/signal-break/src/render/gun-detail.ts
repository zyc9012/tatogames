import { Mesh, Vector3, type BufferGeometry, type Camera, type Object3D } from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'

interface Levels {
  full: BufferGeometry
  distant: BufferGeometry
}

// World clones share their geometry, not their choice of detail. A pooled
// drop may itself be cloned while it is displaying the distant assembly.
export function gunDetail(models: readonly GLTF[]) {
  const levels = new Map<BufferGeometry, Levels>()
  for (const { scene, scenes } of models) {
    const receiver = scene.getObjectByName('Receiver')
    const distant = scenes[1]?.getObjectByName('Distant')
    if (!(receiver instanceof Mesh) || !(distant instanceof Mesh) || receiver.material !== distant.material) {
      throw new Error(`Missing matching distance model for ${scene.name}`)
    }
    const pair = { full: receiver.geometry, distant: distant.geometry }
    levels.set(pair.full, pair)
    levels.set(pair.distant, pair)
  }

  const origin = new Vector3()
  return (model: Object3D, camera: Camera, range: number, animated = false) => {
    const receiver = model.getObjectByName('Receiver')
    if (!(receiver instanceof Mesh) || !receiver.parent) throw new Error('Missing world gun receiver')
    const pair = levels.get(receiver.geometry)
    if (!pair) throw new Error('Unknown world gun geometry')

    const reduced = receiver.geometry === pair.distant
    const distance = origin.setFromMatrixPosition(receiver.matrixWorld).distanceTo(camera.position)
    const useAssembly = !animated && distance > range * (reduced ? .85 : 1)
    if (useAssembly === reduced) return

    // The low mesh already includes the seated magazine, action and optic.
    // Leave the muzzle flash sprite attached and independently visible.
    receiver.geometry = useAssembly ? pair.distant : pair.full
    for (const part of receiver.parent.children) {
      if (part instanceof Mesh && part !== receiver) part.visible = !useAssembly
    }
  }
}

// At 80 pixels per metre the simplification budget spans less than half
// a pixel. Use the drawing buffer and current lens, including both zooms.
export function gunRange(camera: Camera, height: number) {
  const focal = height * camera.projectionMatrix.elements[5] * .5
  return Math.max(5, focal / 80)
}
