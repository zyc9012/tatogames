import { halfLength, halfWidth, heading, hoopX, type Side } from './court.ts'
import type { Player } from './player.ts'
import type { Prop } from './props.ts'

// Each end has three backboards up a giant pool ladder, and every board has a
// lower and an upper slot. All of an end's hoops share one vertical axis, so a
// ball dropped in at the top falls through the lot.
export const boardCount = 3
export const slotCount = 2
export const slotHeight = (board: number, slot: number) => 2.5 + board * 1.05 + slot * 0.42

const weight = 14
// Height of a hoop lying on the floor.
const lying = 0.06

// A place to hang a hoop. The side is the one that scores there.
export interface Perch { side: Side; board: number; slot: number }

// A hoop is always in exactly one state: hanging, carried or loose.
export class Hoop {
  readonly id: number
  // Where it hangs at the start of each half.
  readonly home: Perch
  perch: Perch | null = null
  carrier: Player | null = null

  // The side it last hung for, which tells a steal from a repair, and who threw it last.
  from: Side = 0
  last: Player | null = null
  // 0 hangs firmly and 1 comes off.
  wear = 0
  // How far something has grown across it. At 1 nothing drops through.
  vine = 0
  // A parasol stuck in it, which shuts it just as well.
  plug: Prop | null = null

  // While it hangs, y is the height of the rim.
  x = 0
  y = 0
  z = 0
  vx = 0
  vy = 0
  vz = 0
  // Seconds since it was last hung or held.
  age = 0

  // The slot a good throw will reach, and the seconds left in the air.
  target: Perch | null = null
  due = 0

  constructor(id: number, perch: Perch) {
    this.id = id
    this.home = perch
    this.hang(perch)
  }

  get shut() {
    return this.vine >= 1 || this.plug !== null
  }

  // A ball landing on whatever shuts it, which gives a little each time.
  knock() {
    this.vine -= 0.55
    if (this.plug) this.plug.uses--
  }

  // Rips everything off at once.
  clear() {
    this.vine = 0
    this.plug = null
  }

  get loose() {
    return !this.perch && !this.carrier
  }

  hang(perch: Perch) {
    Object.assign(this, { perch, carrier: null, from: perch.side, target: null, due: 0, wear: 0, vine: 0, plug: null, vx: 0, vy: 0, vz: 0 })
    this.x = heading(perch.side) * hoopX
    this.y = slotHeight(perch.board, perch.slot)
    this.z = 0
  }

  // Lets go of the hoop wherever it is.
  release(vx: number, vy: number, vz: number) {
    Object.assign(this, { perch: null, carrier: null, target: null, due: 0, wear: 0, vine: 0, plug: null, age: 0, vx, vy, vz })
  }

  toss(to: { x: number; y: number; z: number }, seconds: number, target: Perch | null) {
    this.release((to.x - this.x) / seconds, (to.y - this.y) / seconds + weight * seconds / 2, (to.z - this.z) / seconds)
    this.due = seconds
    this.target = target
  }

  // Moves a loose hoop. Reports when a throw reaches the boards or it hits the floor.
  fly(dt: number): 'arrived' | 'floor' | null {
    this.age += dt
    this.x += this.vx * dt
    this.y += this.vy * dt - weight * dt * dt / 2
    this.z += this.vz * dt
    this.vy -= weight * dt

    if (this.due > 0) {
      this.due -= dt
      if (this.due <= 0) return 'arrived'
      return null
    }

    const x = halfLength - 0.36
    const z = halfWidth - 0.36
    if (Math.abs(this.x) > x) {
      this.x = Math.sign(this.x) * x
      this.vx *= -0.4
    }
    if (Math.abs(this.z) > z) {
      this.z = Math.sign(this.z) * z
      this.vz *= -0.4
    }
    if (this.y > lying) return null

    this.y = lying
    const speed = -this.vy
    const bounces = speed > 1.2
    this.vy = bounces ? speed * 0.36 : 0
    const grip = bounces ? 0.6 : Math.exp(-6 * dt)
    this.vx *= grip
    this.vz *= grip
    return bounces ? 'floor' : null
  }
}

// Points for a ball that has dropped through this many hoops, given what its first one is worth.
export const worth = (value: number, hoops: number) => value + hoops - 1

// Both ends start with one hoop on the lower slot of each board.
export function hangHoops() {
  return Array.from({ length: boardCount * 2 }, (_, id) =>
    new Hoop(id, { side: id < boardCount ? 0 : 1, board: id % boardCount, slot: 0 }))
}
