import type { Navigation } from '../ai/navigation.ts'
import { within, type Outline, type Point, type Solid } from '../maps/geometry.ts'
import { trace } from './collision.ts'
import { grasp, reach, toss } from './drops.ts'
import type { Fighter } from './fighter.ts'
import { Flight } from './flight.ts'
import { tick } from './player.ts'

export type Site = 'a' | 'b'
export const plantTime = 3
export const defuseTime = 5
export const deviceTime = 40
// Planting takes six digits and the key that confirms them, one after another
// at this pace in seconds. This is how many of them are down by then.
export const keyPace = .31
export const keysDown = (elapsed: number) => Math.min(7, Math.floor(elapsed / keyPace + .4))
const pickupRange = 1.25

// Where one site lies on top of the other, straight distances say nothing
// about which of them someone is at.
export interface Storeys {
  // Between the feet of those above and those below.
  divide: number
  ward(point: Point): Site
}

export interface Sites {
  centres: Record<Site, Point>
  storeys?: Storeys
  // The courts in which the device can be armed.
  areas: Readonly<Record<Site, Outline>>
  map: Navigation
}

interface Lying {
  position: Point
  // Where to stand to get at it. Nobody fits right where it is at a wall.
  access: Point
  // The way its last carrier looked.
  yaw: number
}

type Placed = Lying & { site: Site }
export type Detonation = Placed & { kind: 'detonated', burst: number }

type State =
  | { kind: 'carried', carrier: Fighter }
  | (Lying & { kind: 'dropped', flight: Flight, exclude: Fighter | undefined })
  | (Placed & { kind: 'armed', deadline: number })
  | (Placed & { kind: 'defused' })
  | Detonation

type Signal = 'drop' | 'land' | 'recover' | 'plant' | 'defuse' | 'armed' | 'beep' | 'detonated' | 'defused'

export class Device {
  state: State
  active = true
  operator: Fighter | undefined
  elapsed = 0
  signal: Signal | undefined
  private readonly world: readonly Solid[]
  private readonly sites: Sites
  private safe: Point
  private nextBeep = 0
  // Whether the operator only took it out to plant, and wants the gun back.
  private fetched = false

  constructor(world: readonly Solid[], sites: Sites, carrier: Fighter) {
    if (carrier.team !== 'attacker') throw new Error('The disruptor needs an attacking carrier')
    this.world = world
    this.sites = sites
    this.state = { kind: 'carried', carrier }
    this.safe = { ...carrier.position }
    carrier.inventory.carry(true)
  }

  get position() {
    return this.state.kind === 'carried' ? this.state.carrier.position : this.state.position
  }

  get duration() { return this.state.kind === 'armed' ? defuseTime : plantTime }

  // All the ground of a court counts, with its steps, but not the top of its
  // goods or walls, where no bot could disarm the device.
  siteAt(p: Point): Site | undefined {
    const { centres, areas, map } = this.sites, ids: readonly Site[] = ['a', 'b']
    return ids.find(id => Math.abs(centres[id].y - p.y) < 1 && within(areas[id], p) && map.canStand(p))
  }

  action(fighter: Fighter) {
    if (!this.active || !fighter.health || !fighter.body.grounded) return undefined
    const state = this.state
    if (state.kind === 'carried' && fighter === state.carrier && this.siteAt(fighter.position)) return 'plant'
    if (state.kind === 'armed' && fighter.team === 'defender' &&
      Math.abs(fighter.position.y - state.position.y) < .45 &&
      Number.isFinite(reach(this.world, fighter.body, state.position, 1.45))) return 'defuse'
    return undefined
  }

  // It is put down a step ahead, or closer if its back or a handle would touch
  // a wall. Some walls have a foot that juts out.
  spot({ position: { x, y, z }, yaw }: Fighter): Point {
    const way = { x: Math.sin(yaw), y: 0, z: -Math.cos(yaw) }
    let ahead = .34
    for (const side of [-.15, 0, .15]) {
      const wall = trace(this.world, { x: x - side * way.z, y: y + .12, z: z + side * way.x }, way, .02, .6)
      if (wall) ahead = Math.min(ahead, wall.distance - .2)
    }
    ahead = Math.max(0, ahead)

    const above = { x: x + ahead * way.x, y: y + .3, z: z + ahead * way.z }
    const floor = trace(this.world, above, { x: 0, y: -1, z: 0 }, 0, .6)
    return floor ? { ...above, y: above.y - floor.distance } : { x, y, z }
  }

  private drop(carrier: Fighter, thrown: boolean) {
    this.state = { ...this.launch(carrier, thrown), kind: 'dropped', yaw: carrier.yaw, exclude: carrier }
    this.signal = 'drop'
    this.stop()
    carrier.inventory.carry(false)
  }

  // It must not end on a roof or a crate that no bot can climb, nor outside of
  // the map. Throw it less far then, and if nothing helps use the last walkable
  // footing of its carrier.
  private launch(carrier: Fighter, thrown: boolean) {
    for (const strength of thrown ? [1, .75, .5, .25, .1, 0] : [.25, .1, 0]) {
      const flight = toss(this.world, carrier, strength)
      const access = flight.end && this.sites.map.footing(flight.end)
      if (access) return { flight, position: flight.position, access }
    }
    const flight = new Flight([this.safe])
    return { flight, position: flight.position, access: this.safe }
  }

  private recover(attackers: readonly Fighter[]) {
    const state = this.state
    if (state.kind !== 'dropped') return
    let closest = Infinity
    let owner: Fighter | undefined
    for (const fighter of attackers) {
      if (!fighter.health || fighter.team !== 'attacker') continue
      const d = grasp(this.world, fighter.body, state.flight, pickupRange)
      if (fighter === state.exclude) {
        if (!Number.isFinite(d)) state.exclude = undefined
      } else if (d < closest) {
        closest = d
        owner = fighter
      }
    }
    if (owner) {
      this.safe = state.access
      this.state = { kind: 'carried', carrier: owner }
      this.signal = 'recover'
      owner.inventory.carry(true)
    }
  }

  private stop() {
    if (this.fetched && this.operator?.health && this.operator.inventory.device) this.operator.inventory.equip('last')
    this.fetched = false
    this.operator = undefined
    this.elapsed = 0
  }

  finish() {
    // Keep the winning tick's signal and detonation for audio and rendering.
    this.active = false
    this.stop()
  }

  // Commit after combat: an operator eliminated on the last tick cannot
  // complete an action, and another player never inherits partial progress.
  step(time: number, attackers: readonly Fighter[], user: Fighter | undefined, release: boolean) {
    this.signal = undefined
    if (!this.active) return
    const state = this.state
    if (state.kind === 'dropped') {
      if (state.flight.step()) this.signal = 'land'
      return this.recover(attackers)
    }
    if (state.kind === 'carried') {
      const { carrier } = state
      if (!carrier.health || release) return this.drop(carrier, release)
      const p = carrier.position
      if (carrier.body.grounded && Math.hypot(p.x - this.safe.x, p.y - this.safe.y, p.z - this.safe.z) > .25 &&
        this.sites.map.canStand(p)) this.safe = { ...p }
    }

    const action = user && this.action(user)
    if (!action || !user || user.body.speed > .15) this.stop()
    else {
      const { inventory } = user
      if (user !== this.operator) {
        this.stop()
        this.operator = user
      }
      if (action === 'plant') {
        if (!inventory.device) {
          inventory.equip('device')
          this.fetched = true
        }
        if (inventory.draw) return
      }
      if (!this.elapsed) this.signal = action
      this.elapsed += tick
      if (this.elapsed >= this.duration) {
        if (state.kind === 'carried') {
          const site = this.siteAt(user.position)!
          const access = { ...user.position }
          this.state = { kind: 'armed', site, position: this.spot(user), access, yaw: user.yaw, deadline: time + deviceTime }
          this.signal = 'armed'
          this.nextBeep = time + 1
          this.fetched = false
          inventory.carry(false)
        } else if (state.kind === 'armed') {
          this.state = { ...state, kind: 'defused' }
          this.signal = 'defused'
        }
        this.stop()
        return
      }
    }

    // A full defuse on the deadline tick counts. Otherwise the timer wins.
    if (state.kind !== 'armed') return
    const remaining = state.deadline - time
    if (remaining <= 0) {
      const position = { ...state.position, y: state.position.y + .12 }
      this.state = { ...state, kind: 'detonated', position, burst: time }
      this.signal = 'detonated'
      this.stop()
    } else if (time >= this.nextBeep) {
      this.nextBeep = time + (remaining <= 5 ? .25 : remaining <= 12 ? .5 : 1)
      this.signal ??= 'beep'
    }
  }
}
