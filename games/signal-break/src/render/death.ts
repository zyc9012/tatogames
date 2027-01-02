import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import type { Solid } from '../maps/geometry.ts'
import { ceilingAt, floorAt, trace } from '../simulation/collision.ts'
import type { Player } from '../simulation/player.ts'

export const fallDuration = .78
const clearance = .18
const pullback = 2.15
const lift = 1.45

// The body needs 1.15 m behind it. Check both shoulders at standing and
// resting height so a side wall doesn't push the camera through the head.
function framing(world: readonly Solid[], player: Player, ground: number, ceiling: number) {
  const low = { ...player.position, y: ground + .48 }
  const high = { ...player.position, y: player.position.y + player.height * .72 }
  const rear = -player.yaw
  let best = -1
  let choice = { turn: 0, angle: rear }
  const ray = new Vector3()
  const room = (point: typeof low) => trace(world, point, ray, clearance, 1)?.distance ?? 1
  for (const step of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const turn = step * Math.PI / 4
    const back = rear + turn
    ray.set(Math.sin(back), 0, Math.cos(back)).multiplyScalar(1.25)
    const body = room(low)
    if (body <= best) continue
    for (const shoulder of [-.38, .38, 0]) {
      const angle = back + shoulder
      ray.set(Math.sin(angle) * pullback, Math.min(lift, ceiling - low.y - clearance), Math.cos(angle) * pullback)
      const seated = room(low)
      ray.y = Math.min(lift, ceiling - high.y - clearance)
      const space = Math.min(body, seated, room(high))
      if (space > best) {
        best = space
        choice = { turn, angle }
        if (best === 1) return choice
      }
    }
  }
  return choice
}

export class DeathCamera {
  private readonly world: readonly Solid[]
  private readonly player: Player
  private readonly ground: number
  private readonly ceiling: number
  private readonly direction: ReturnType<typeof framing>
  private readonly focus = new Vector3()
  private readonly boom = new Vector3()

  constructor(world: readonly Solid[], player: Player) {
    this.world = world
    this.player = player
    this.ground = player.grounded ? player.position.y : floorAt(world, player.position, 0)
    this.ceiling = ceilingAt(world, player.position)
    this.direction = framing(world, player, this.ground, this.ceiling)
  }

  frame(camera: PerspectiveCamera, age: number, reduced: boolean) {
    const { player, ground, focus, boom } = this
    const { x, y, z } = player.position
    const fall = MathUtils.clamp(age / fallDuration, 0, 1)
    const land = MathUtils.smoothstep(fall, 0, .55)
    const lie = MathUtils.smoothstep(fall, .1, 1)
    const base = MathUtils.lerp(y, ground, land)
    const pull = reduced ? 1 : 1 - (1 - Math.min(1, fall * 1.3)) ** 3
    const { turn, angle } = this.direction
    const back = turn - player.yaw
    const distance = MathUtils.lerp(.82, pullback, pull)
    focus.set(x, reduced ? ground + .78 : base + MathUtils.lerp(player.height * .72, .48, lie), z)
    const rise = Math.min(MathUtils.lerp(.4, lift, pull), this.ceiling - focus.y - clearance)
    boom.set(Math.sin(angle) * distance, rise, Math.cos(angle) * distance)

    // A padded segment keeps the near plane on the player's side of cover.
    const wall = trace(this.world, focus, boom, clearance, 1)
    camera.position.copy(focus).addScaledVector(boom, wall?.distance ?? 1)
    const offset = .32 * (reduced ? 1 : lie)
    focus.x += Math.sin(back) * offset
    focus.z += Math.cos(back) * offset
    camera.lookAt(focus)
    return { x, y: base, z, ground, yaw: Math.PI - player.yaw + turn * land, fall }
  }
}
