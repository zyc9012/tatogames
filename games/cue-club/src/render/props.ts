import { Group, InstancedMesh, Mesh } from 'three'

// Batch in the unplaced group's coordinates. Each wall stays separate
// so the camera can still cull the furniture behind the player.
export function batchProps(group: Group) {
  group.updateMatrixWorld()
  const batches = new Map<string, Mesh[]>()
  group.traverse(part => {
    if (!(part instanceof Mesh) || Array.isArray(part.material) || part.material.transparent) return

    const key = `${part.geometry.id}:${part.material.id}`
    const batch = batches.get(key)
    if (batch) batch.push(part)
    else batches.set(key, [part])
  })

  for (const parts of batches.values()) {
    if (parts.length < 2) continue
    const { geometry, material } = parts[0]!
    const batch = new InstancedMesh(geometry, material, parts.length)
    parts.forEach((part, index) => {
      batch.setMatrixAt(index, part.matrixWorld)
      part.removeFromParent()
    })
    group.add(batch)
  }

  return group
}

export function freezeProps(group: Group) {
  group.updateMatrixWorld(true)
  group.traverse(part => {
    part.matrixAutoUpdate = false
    part.matrixWorldAutoUpdate = false
  })
  return group
}
