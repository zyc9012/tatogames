import { Box3, MathUtils, type PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'

import { axes, type Move, type Size } from '../cube.ts'
import type { CubeView } from './view.ts'

type Swipe = Pick<Move, 'axis' | 'layer'> & { tangent: Vector2 }

export function pickSwipes(camera: PerspectiveCamera, size: Size, pointer: Vector2): Swipe[] | null {
  const ray = new Raycaster()
  ray.setFromCamera(pointer, camera)

  // Use a continuous box so the tiny gaps between stickers are draggable too.
  const half = size / 2
  const box = new Box3(new Vector3().setScalar(-half), new Vector3().setScalar(half))
  const hit = ray.ray.intersectBox(box, new Vector3())
  if (!hit) return null

  const side = axes.reduce((a, b) => Math.abs(hit[a]) > Math.abs(hit[b]) ? a : b)
  const normal = new Vector3()
  normal[side] = Math.sign(hit[side])

  const origin = hit.clone().project(camera)

  return axes.filter(axis => axis !== side).map(axis => {
    // Project the positive turn's surface tangent into the current camera view.
    const delta = new Vector3()
    delta[axis] = 1
    delta.cross(normal).add(hit).project(camera).sub(origin)

    const tangent = new Vector2(delta.x * camera.aspect, -delta.y).normalize()

    const layer = MathUtils.clamp(Math.floor(hit[axis] + half), 0, size - 1)

    return { axis, layer, tangent }
  })
}

interface Drag {
  id: number
  start: Vector2
  choices: Swipe[] | null
  swipe?: Swipe
  distance: number
  angle: number
}

export function bindDrag(canvas: HTMLCanvasElement, view: CubeView, turn: (move: Move, angle: number) => void) {
  let drag: Drag | undefined
  canvas.addEventListener('contextmenu', event => event.preventDefault())

  canvas.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || (event.button !== 0 && event.button !== 2)) return

    event.preventDefault()
    view.finish()

    const { pointerId: id, clientX: x, clientY: y } = event

    const rect = canvas.getBoundingClientRect()
    const pointer = new Vector2(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height)
    const choices = event.button === 0 ? pickSwipes(view.camera, view.size, pointer) : null

    drag = { id, start: new Vector2(x, y), choices, distance: 0, angle: 0 }
    canvas.setPointerCapture(id)
  })

  function move(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return

    const point = new Vector2(event.clientX, event.clientY)

    const delta = point.clone().sub(drag.start)

    if (!drag.choices) {
      drag.start.copy(point)
      view.orbit(delta.x * 2.6 / view.side, delta.y * 2.6 / view.side)
      return
    }

    // Lock the slice once the drag has a direction, but allow dragging it back.
    if (!drag.swipe) {
      if (delta.length() < 6) return
      drag.swipe = drag.choices.reduce((a, b) =>
        Math.abs(delta.dot(a.tangent)) > Math.abs(delta.dot(b.tangent)) ? a : b)
    }

    drag.distance = delta.dot(drag.swipe.tangent)
    drag.angle = MathUtils.clamp(drag.distance / (view.side * 0.55), -1, 1) * Math.PI / 2
    view.pose(drag.swipe, drag.angle)
  }

  function release() {
    if (!drag) return
    const { id } = drag
    drag = undefined
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }

  function cancel() {
    if (!drag) return
    release()
    view.finish()
  }

  canvas.addEventListener('pointermove', move)

  canvas.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.id) return

    move(event)

    const { swipe, distance, angle } = drag
    if (!swipe || Math.abs(distance) < 12) return cancel()

    release()
    turn({ axis: swipe.axis, layer: swipe.layer, direction: distance > 0 ? 1 : -1 }, angle)
  })

  for (const type of ['pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(type, event => {
      if (event.pointerId === drag?.id) cancel()
    })
  }

  window.addEventListener('blur', cancel)

  return cancel
}
