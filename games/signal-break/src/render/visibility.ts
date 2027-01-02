import {
  Box3, Frustum, InstancedMesh, Matrix4, Mesh, SkinnedMesh, Sphere, Vector3, type Object3D, type PerspectiveCamera,
} from 'three'
import type { Solid, Surface } from '../maps/geometry.ts'

// Hidden only from the player. The sun has other sightlines.
export const occludedLayer = 3

// Stay inside the flat part of the masonry, beyond even its 65 mm bevels.
const inset = .1
const opaque = new Set<Surface>(['building', 'wall', 'deck', 'crate', 'container'])

class Slab {
  private low: number
  private high: number
  private left = 0
  private right = 0
  enter = 0
  exit = 1

  constructor(min: number, max: number) {
    this.low = min + inset
    this.high = max - inset
  }

  from(min: number, max: number) {
    this.left = this.low - min
    this.right = max - this.high
  }

  // For all segments from the eye cell to the target box, bound the latest
  // entry and earliest exit on this axis. Segment time runs from 0 to 1.
  crosses(min: number, max: number) {
    const left = min - this.low
    const right = this.high - max
    if ((this.left >= 0 && left <= 0) || (this.right >= 0 && right <= 0)) return false
    this.enter = Math.max(this.left > 0 ? this.left / (this.left + left) : 0,
      this.right > 0 ? this.right / (this.right + right) : 0)
    this.exit = Math.min(left < 0 ? this.left / (this.left + left) : 1,
      right < 0 ? this.right / (this.right + right) : 1)
    return true
  }
}

function cover(solids: readonly Solid[]) {
  // A rotated leaf or triangular corner does not fill its collision bounds.
  const walls = solids.filter(s => opaque.has(s.surface) && !s.open && !s.diagonal && !s.leaf && !s.dx && !s.dz &&
    Math.min(s.x1 - s.x0, s.z1 - s.z0, s.top - s.bottom) > 2 * inset).map(s => ({
    box: new Box3(new Vector3(s.x0, s.bottom, s.z0), new Vector3(s.x1, s.top, s.z1)),
    closed: s.surface === 'deck',
    x: new Slab(s.x0, s.x1), y: new Slab(s.bottom, s.top), z: new Slab(s.z0, s.z1),
  }))
  const active: typeof walls = []

  return {
    from(cell: Box3) {
      active.length = 0
      for (const wall of walls) {
        // Only decks have a rendered underside.
        if ((!wall.closed && cell.min.y <= wall.box.min.y) || cell.intersectsBox(wall.box)) continue
        wall.x.from(cell.min.x, cell.max.x)
        wall.y.from(cell.min.y, cell.max.y)
        wall.z.from(cell.min.z, cell.max.z)
        active.push(wall)
      }
    },
    hides({ min, max }: Box3) {
      for (const { x, y, z } of active) {
        if (!x.crosses(min.x, max.x) || !z.crosses(min.z, max.z) || x.enter >= z.exit || z.enter >= x.exit) continue
        // Every ray must overlap all three slabs. Compare different axes:
        // a single ray always enters a given slab before leaving it.
        if (y.crosses(min.y, max.y) && y.enter < Math.min(x.exit, z.exit) && y.exit > Math.max(x.enter, z.enter)) return true
      }
      return false
    },
  }
}

function meshBounds(mesh: Mesh, matrix: Matrix4, box: Box3) {
  const geometry = mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  return box.copy(geometry.boundingBox!).applyMatrix4(matrix).expandByScalar(.01)
}

function regions(mesh: Mesh) {
  if (!(mesh instanceof InstancedMesh)) return [meshBounds(mesh, mesh.matrixWorld, new Box3())]

  // A single draw can span several streets. Group nearby instances for
  // testing only; keep the original instance order, buffers and draw calls.
  const tiles = new Map<string, Box3>()
  const matrix = new Matrix4()
  const bounds = new Box3()
  const centre = new Vector3()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix)
    meshBounds(mesh, matrix.premultiply(mesh.matrixWorld), bounds).getCenter(centre)
    const key = `${Math.floor(centre.x / 6)},${Math.floor(centre.z / 6)}`
    const tile = tiles.get(key)
    if (tile) tile.union(bounds)
    else tiles.set(key, bounds.clone())
  }
  return [...tiles.values()]
}

export function visibility(solids: readonly Solid[], scenery: Object3D) {
  const walls = cover(solids)
  const cell = new Box3()
  const bounds = new Box3()
  const sphere = new Sphere()
  const frustum = new Frustum()
  const projection = new Matrix4()
  const inView = (box: Box3) => frustum.intersectsBox(box)
  const batches: { mesh: Mesh, boxes: Box3[], exposed: Box3[] }[] = []
  scenery.updateWorldMatrix(true, true)
  scenery.traverse(mesh => {
    if (mesh instanceof Mesh && mesh.static) batches.push({ mesh, boxes: regions(mesh), exposed: [] })
  })

  function moving(object: Object3D) {
    if (!(object instanceof Mesh)) return
    if (object instanceof SkinnedMesh) {
      // Use the rig's pose envelope, with room for headgear on a sloped fall.
      if (!object.boundingSphere) throw new Error(`Missing animated bounds: ${object.name}`)
      sphere.copy(object.boundingSphere).applyMatrix4(object.matrixWorld).getBoundingBox(bounds).expandByScalar(.1)
    } else meshBounds(object, object.matrixWorld, bounds)
    object.layers.set(walls.hides(bounds) ? occludedLayer : 0)
  }

  return {
    update(camera: PerspectiveCamera) {
      // Include the whole near plane, even when turning or changing lenses.
      const p = camera.projectionMatrix.elements
      const reach = camera.near * Math.hypot(1, 1 / p[0], 1 / p[5])
      bounds.set(camera.position, camera.position).expandByScalar(reach)
      if (!cell.containsBox(bounds)) {
        // Reuse only decisions valid everywhere within this 40 cm margin.
        cell.copy(bounds).expandByScalar(.4)
        walls.from(cell)
        for (const { boxes, exposed } of batches) {
          exposed.length = 0
          for (const box of boxes) if (!walls.hides(box)) exposed.push(box)
        }
      }

      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const { mesh, exposed } of batches) {
        mesh.layers.set(exposed.some(inView) ? 0 : occludedLayer)
      }
    },
    actor(model: Object3D) {
      model.traverseVisible(moving)
    },
  }
}
