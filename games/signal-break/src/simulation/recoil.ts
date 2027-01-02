import type { Point } from '../maps/geometry.ts'
import { clamp } from './collision.ts'
import { kicks, type Firearm, type Handling } from './firearm.ts'
import { aimSpeed, crouchSpeed, jumpSpeed, runSpeed, tick, type Player } from './player.ts'

// What a shot does to the hands works as in CS2. It throws them along the way
// of the spray with a certain speed, and they swing back by themselves: by a
// share and by a fixed amount each second, while the speed wears off.
const degree = Math.PI / 180
const fade = Math.exp(-8 * tick)
const pull = 18 * degree * tick
const drag = Math.exp(-4.5 * tick)
// Bullets leave at twice that offset. The view follows less than half of it, so
// they strike above the crosshair, and each shot jolts the view a little more.
const gain = 2
const follow = .45 * gain
const jolt = .055
const settle = Math.exp(-18 * tick)
// A pause this long in seconds starts the way of the spray all over again.
const rest = .55
// Landing after a jump costs as much as in CS2, where one comes down faster.
const thud = 302 / jumpSpeed

interface Offset { yaw: number, pitch: number }

// How far the gun has climbed in somebody's hands, and how steady they are.
// Angles are in radians, and inaccuracy is the tangent of an angle.
export class Recoil {
  private readonly offset: Offset = { yaw: 0, pitch: 0 }
  private readonly speed: Offset = { yaw: 0, pitch: 0 }
  private readonly shake: Offset = { yaw: 0, pitch: 0 }
  private gun: Firearm | undefined
  private shots = 0
  private last = -Infinity
  private loose = 0

  // Where the bullets go, seen from where one aims.
  get muzzle(): Offset { return { yaw: gain * this.offset.yaw, pitch: gain * this.offset.pitch } }
  get view(): Offset {
    return { yaw: follow * this.offset.yaw + this.shake.yaw, pitch: follow * this.offset.pitch + this.shake.pitch }
  }

  // Once per tick, after the body has moved. `aim` goes from the hip to the scope.
  step(gun: Firearm | undefined, body: Player, aim: number) {
    const { offset, speed, shake } = this
    const size = Math.hypot(offset.yaw, offset.pitch) * fade
    const keep = size > pull ? fade * (1 - pull / size) : 0
    // Nobody sees the last of it.
    const still = !keep && Math.hypot(speed.yaw, speed.pitch) < .002
    for (const axis of ['yaw', 'pitch'] as const) {
      offset[axis] = still ? 0 : offset[axis] * keep + speed[axis] * (1 + drag) * tick / 2
      speed[axis] *= still ? 0 : drag
      shake[axis] *= still ? 0 : settle
    }

    if (gun !== this.gun) {
      this.gun = gun
      this.shots = this.loose = 0
    }
    if (!gun) return
    const { handling } = gun.spec, stance = steadiness(handling, body, aim)
    this.loose += mode(handling, aim).land * thud * body.impact
    if (this.loose < stance + .00001) this.loose = stance
    else this.loose = stance + (this.loose - stance) * 10 ** (-tick / this.recovery(handling, body))
  }

  // Seconds until a tenth is left of what a shot or a landing has added. Long
  // sprays take longer.
  private recovery({ recovery, sustained = recovery, after: [from, to] = [0, 1] }: Handling, body: Player) {
    const low = body.grounded ? body.crouch : 1
    const [first, later] = [recovery, sustained].map(([crouch, stand]) => stand + (crouch - stand) * low) as [number, number]
    return first + (later - first) * clamp((this.shots - from) / (to - from), 0, 1)
  }

  // The widest that the next shot can stray.
  inaccuracy({ spec: { handling } }: Firearm, body: Player, aim: number) {
    return Math.min(1, this.loose + haste(handling, body, aim)) + handling.spread
  }

  // One shot: where it goes, and what it does to the hands. `error` is how far
  // from the target somebody aims who is not a machine.
  fire(gun: Firearm, body: Player, aim: number, time: number, random: () => number, { yaw, pitch }: Offset = body, error = 0): Point {
    const { handling, interval } = gun.spec, { muzzle } = this
    // Within both circles the middle is hit most often.
    const circles = [[Math.min(1, this.loose + haste(handling, body, aim)), random()], [handling.spread, random()],
      ...error ? [[Math.tan(error), Math.sqrt(random())]] : []]
    let right = 0, up = 0
    for (const [radius, share] of circles) {
      const turn = random() * 2 * Math.PI
      right += radius! * share! * Math.cos(turn)
      up += radius! * share! * Math.sin(turn)
    }

    const idle = time - this.last - interval
    if (idle > tick) this.shots *= clamp(1 - idle / Math.max(tick, rest - interval), 0, 1)
    const way = kicks(gun.spec, aim), { turn, size } = way[Math.min(way.length - 1, Math.floor(this.shots))]!
    for (const [axis, share] of [['yaw', Math.sin(turn)], ['pitch', Math.cos(turn)]] as const) {
      this.speed[axis] += size * share
      this.shake[axis] += jolt * size * share
    }
    this.shots++
    this.last = time
    this.loose += handling.fire
    return direction(yaw + muzzle.yaw, pitch + muzzle.pitch, right, up)
  }
}

// Figures that differ through the scope.
function mode({ scoped, ...hip }: Handling, aim: number) {
  return scoped && aim >= .75 ? { ...hip, ...scoped } : hip
}

// What the stance costs, until it changes.
function steadiness(handling: Handling, body: Player, aim: number) {
  const { stand, crouch, ladder, jump } = mode(handling, aim)
  if (body.climbing) return stand + ladder
  return body.grounded ? stand + (crouch - stand) * body.crouch : stand + jump
}

// What moving costs while it lasts. Creeping along in a crouch is free, and a
// quiet walk costs less than the same pace in a run.
function haste({ move, leap, apex = 0 }: Handling, body: Player, aim: number) {
  const top = runSpeed + (aimSpeed - runSpeed) * aim, slow = (crouchSpeed + .05) / top
  const share = clamp((body.speed / top - slow) / (.95 - slow), 0, 1)
  const ground = move * (body.walking ? share : share ** .25)
  if (body.grounded || body.climbing) return ground
  // The top of a jump is the steadiest part of it.
  const rush = (Math.sqrt(Math.abs(body.velocity.y) / jumpSpeed) - .25) / .75
  return ground + clamp(apex + (leap - apex) * rush, 0, 2 * leap)
}

// A direction from where one looks, and how far beside it on a plane that is
// one metre away. This stays round even when looking steeply up or down.
export function direction(yaw: number, pitch: number, right: number, up: number): Point {
  const forward = Math.cos(pitch) - up * Math.sin(pitch)
  const length = Math.hypot(1, right, up)
  return {
    x: (forward * Math.sin(yaw) + right * Math.cos(yaw)) / length,
    y: (Math.sin(pitch) + up * Math.cos(pitch)) / length,
    z: (-forward * Math.cos(yaw) + right * Math.sin(yaw)) / length,
  }
}
