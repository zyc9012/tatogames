import { halfLength, halfWidth, other } from './court.ts'
import type { Hoop } from './hoops.ts'
import type { Cue, Match } from './match.ts'
import type { Player } from './player.ts'
import { Random } from './random.ts'
import type { CourtId } from './roster.ts'
import { spread } from './shooting.ts'

// What the crowd throws in. A swim ring pins someone's arms, a parasol shuts a hoop, an
// air bed knocks people flat or bounces them, and an ice-cream trolley is there to ride.
export type PropKind = 'ring' | 'parasol' | 'airbed' | 'trolley'

const stock: Record<CourtId, readonly [PropKind, PropKind]> = {
  lido: ['ring', 'airbed'], pontoon: ['ring', 'parasol'], roof: ['parasol', 'airbed'], roundhouse: ['trolley', 'ring'],
  glasshouse: ['trolley', 'parasol'], library: ['airbed', 'trolley'], playhouse: ['parasol', 'trolley'], loft: ['ring', 'airbed'],
}

const weight = 14
// Height of the middle of each thing when it lies on the floor.
const lying: Record<PropKind, number> = { ring: 0.12, parasol: 0.14, airbed: 0.09, trolley: 0 }
// Seconds before the crowd wants something back.
const patience = 18
const every: readonly PropKind[] = ['ring', 'parasol', 'airbed', 'trolley']

// Seconds a ring stays on, and how many of them each press of a button shakes off.
const pinned = 5
const wriggle = 0.75
// Seconds a parasol blocks a hoop unless enough balls hit it first.
const plugged = 13
// Take-off speed from an air bed, in m/s, and how close its middle has to be.
const bounce = 11.6
export const bedSize = 0.95

// A trolley's best speed in m/s, seconds of ride, and metres from the rider to its nose.
export const rideSpeed = 8.4
const journey = 13
const nose = 0.95
// Speeds at which it bowls people over, and at which a wall throws the rider off.
const ram = 4
const smash = 5.5

export class Prop {
  readonly kind: PropKind
  state: 'flying' | 'lying' | 'held' | 'worn' | 'stuck' | 'ridden' = 'flying'
  // Whoever holds, wears or rides it, and whoever let go of it last.
  owner: Player | null = null
  by: Player | null = null
  // The hoop a parasol is on its way to or stuck in.
  hoop: Hoop | null = null

  x = 0
  y = 0
  z = 0
  vx = 0
  vy = 0
  vz = 0
  // Heading in radians, like a player's.
  yaw = 0

  // Seconds left of a planned flight, which nothing gets in the way of.
  due = 0
  // Seconds until it comes off, drops out, falls apart or goes back to the crowd.
  left = patience
  // Knocks, bounces or crashes it can still take.
  uses: number

  constructor(kind: PropKind) {
    this.kind = kind
    this.uses = kind === 'airbed' ? 4 : kind === 'trolley' ? 3 : 2
  }

  // Free for a court to push around.
  get loose() {
    return this.state === 'lying' || (this.state === 'flying' && this.due <= 0)
  }

  get still() {
    return this.state === 'lying' && Math.hypot(this.vx, this.vz) < 2.5
  }

  // Sends it to a point, where it arrives after the given time.
  toss(to: { x: number; y: number; z: number }, seconds: number) {
    this.release((to.x - this.x) / seconds, (to.y - this.y) / seconds + weight * seconds / 2, (to.z - this.z) / seconds)
    this.due = seconds
  }

  // Leaves whoever or whatever it was on.
  release(vx: number, vy: number, vz: number) {
    const { owner, hoop } = this
    if (owner) {
      if (owner.prop === this) owner.prop = null
      if (owner.ring === this) owner.ring = null
      if (owner.ride === this) owner.ride = null
      this.by = owner
    }
    if (hoop?.plug === this) hoop.plug = null
    // Wheels stay on the floor.
    const state = this.kind === 'trolley' && this.y < 0.05 && vy <= 0 ? 'lying' : 'flying'
    Object.assign(this, { owner: null, hoop: null, state, due: 0, left: patience, vx, vy, vz })
  }
}

export class Props {
  readonly list: Prop[] = []
  private readonly enabled: boolean
  private kinds: readonly PropKind[]
  // Most things in play at once.
  private most = 2
  // Kept apart from the match's own dice, so the crowd never changes how a shot falls.
  private random: Random
  private due = 0
  // Share of the usual wait between two throws, and somebody the crowd likes to throw to.
  private hurry = 1
  fan: Player | null = null

  constructor(court: CourtId, seed: number, enabled: boolean) {
    this.enabled = enabled
    this.kinds = stock[court]
    this.random = new Random(seed ^ 0x3c6ef372)
    this.clear()
  }

  // A crowd with more to throw than usual brings everything it has.
  stockUp(most: number, hurry: number) {
    this.kinds = every
    this.most = most
    this.hurry = hurry
  }

  // Empties the court for a tip-off.
  clear() {
    for (const prop of this.list.splice(0)) prop.release(0, 0, 0)
    this.due = this.random.between(7, 11) * this.hurry
  }

  private remove(prop: Prop) {
    prop.release(0, 0, 0)
    this.list.splice(this.list.indexOf(prop), 1)
  }

  private tell(match: Match, type: Cue['type'], prop: Prop, power = 0, player: Player | null = null) {
    match.cue(type, prop, power, 0, 1, player).prop = prop.kind
  }

  step(match: Match, dt: number) {
    this.due -= dt
    if (this.enabled && this.due <= 0) {
      this.due = this.random.between(11, 17) * this.hurry
      if (this.list.length < this.most) this.throwIn(match)
    }
    for (const prop of [...this.list]) this.move(match, prop, dt)
  }

  // Never the same thing twice at once.
  private throwIn(match: Match) {
    const kinds = this.kinds.filter(kind => !this.list.some(prop => prop.kind === kind))
    const prop = new Prop(kinds[Math.floor(this.random.next() * kinds.length)]!)
    Object.assign(prop, { x: this.random.between(-8, 8), y: 2.6, z: -8.4, yaw: this.random.between(-3, 3) })
    const { fan } = this
    const near = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value + this.random.between(-1.2, 1.2)))
    const spot = fan ? { x: near(fan.x, 8), z: near(fan.z, 4) } : { x: this.random.between(-6.5, 6.5), z: this.random.between(-2.5, 3.5) }
    prop.toss({ ...spot, y: lying[prop.kind] }, 1.25)
    this.list.push(prop)
    this.tell(match, 'incoming', prop)
  }

  private move(match: Match, prop: Prop, dt: number) {
    const { owner } = prop
    if (prop.state !== 'held') prop.left -= dt

    switch (prop.state) {
      case 'held':
        Object.assign(prop, owner!.carryHoop())
        prop.yaw = owner!.facing
        break

      case 'worn':
        Object.assign(prop, { x: owner!.x, y: owner!.y + owner!.traits.height * 0.52, z: owner!.z, yaw: owner!.facing })
        if (prop.left > 0) break
        prop.release(this.random.between(-1.5, 1.5), 4.5, this.random.between(-1.5, 1.5))
        this.tell(match, 'freed', prop, 0, owner)
        break

      case 'stuck': {
        const { hoop } = prop
        if (hoop?.plug === prop && prop.left > 0 && prop.uses > 0) break
        prop.release(-Math.sign(prop.x) * 2.2, 2.4, this.random.between(-1.5, 1.5))
        this.tell(match, 'popped', prop)
        break
      }

      case 'ridden': this.drive(match, prop, owner!); break
      case 'flying': this.fly(match, prop, dt); break
      case 'lying': this.rest(match, prop, dt)
    }
  }

  private fly(match: Match, prop: Prop, dt: number) {
    prop.x += prop.vx * dt
    prop.y += prop.vy * dt - weight * dt * dt / 2
    prop.z += prop.vz * dt
    prop.vy -= weight * dt

    if (prop.due > 0) {
      prop.due -= dt
      if (prop.due <= 0) this.arrive(match, prop)
      return
    }
    this.bound(prop)
    this.hit(match, prop)
    if (prop.state !== 'flying' || prop.y > lying[prop.kind]) return

    prop.y = lying[prop.kind]
    const speed = -prop.vy
    const bounces = speed > 2.2
    prop.vy = bounces ? speed * 0.32 : 0
    prop.vx *= 0.6
    prop.vz *= 0.6
    if (bounces) this.tell(match, 'thud', prop, speed)
    else Object.assign(prop, { state: 'lying', left: patience })
  }

  // The end of a planned flight: in the hoop, off the boards or onto the floor.
  private arrive(match: Match, prop: Prop) {
    const { hoop } = prop
    if (!hoop) return
    if (!hoop.perch || hoop.shut) {
      prop.release(prop.vx * -0.35, 0, prop.vz * 0.5)
      return
    }
    hoop.plug = prop
    Object.assign(prop, { state: 'stuck', x: hoop.x, y: hoop.y, z: hoop.z, vx: 0, vy: 0, vz: 0, left: plugged })
    this.tell(match, 'plugged', prop, hoop.perch.side)
  }

  // Something thrown at a rival, on its way past them.
  private hit(match: Match, prop: Prop) {
    const { by, kind } = prop
    if (!by || kind === 'trolley' || Math.hypot(prop.vx, prop.vz) < 4) return

    for (const rival of match.rivals(by)) {
      const above = prop.y - rival.y
      if (!rival.standing || rival.shield > 0 || rival.ring || rival.leap?.cannonball) continue
      if (rival.distance(prop) > 0.66 || above < 0 || above > rival.traits.height * 1.1) continue

      const angle = Math.atan2(prop.vx, prop.vz)
      if (kind !== 'ring') {
        prop.release(prop.vx * -0.25, 2.4, prop.vz * -0.25)
        match.floor(rival, angle, kind === 'airbed' ? 6 : 4)
        return
      }

      match.disarm(rival, angle)
      rival.ride?.release(rival.vx, 0, rival.vz)
      rival.ring = prop
      Object.assign(prop, { state: 'worn', owner: rival, left: pinned })
      this.tell(match, 'ringed', prop, 0, rival)
      return
    }
  }

  private rest(match: Match, prop: Prop, dt: number) {
    // A court can throw it up again.
    if (prop.vy > 0.5) {
      prop.state = 'flying'
      return
    }
    if (prop.left <= 0) {
      this.tell(match, 'fetched', prop)
      this.remove(prop)
      return
    }

    const wheels = prop.kind === 'trolley'
    const grip = Math.exp(-(wheels ? 1 : 7) * dt)
    prop.vx *= grip
    prop.vz *= grip
    prop.x += prop.vx * dt
    prop.z += prop.vz * dt
    const speed = Math.hypot(prop.vx, prop.vz)
    if (this.bound(prop) && wheels && speed > smash) this.crash(match, prop, speed)
    // Someone who jumps off sends it on ahead.
    if (wheels && prop.by && speed > ram) this.bowl(match, prop, prop.by, prop)
  }

  private bound(prop: Prop) {
    const [x, z] = [halfLength - 0.45, halfWidth - 0.45]
    const over = Math.abs(prop.x) > x || Math.abs(prop.z) > z
    if (Math.abs(prop.x) > x) {
      prop.x = Math.sign(prop.x) * x
      if (prop.vx * prop.x > 0) prop.vx *= -0.4
    }
    if (Math.abs(prop.z) > z) {
      prop.z = Math.sign(prop.z) * z
      if (prop.vz * prop.z > 0) prop.vz *= -0.4
    }
    return over
  }

  // Keeps a trolley under its rider and off the walls, and runs people over with it.
  private drive(match: Match, prop: Prop, rider: Player) {
    const [sin, cos] = [Math.sin(rider.facing), Math.cos(rider.facing)]
    const speed = Math.hypot(rider.vx, rider.vz)
    const front = { x: rider.x + sin * nose, z: rider.z + cos * nose }
    const outX = Math.max(0, Math.abs(front.x) - halfLength + 0.1) * Math.sign(front.x)
    const outZ = Math.max(0, Math.abs(front.z) - halfWidth + 0.1) * Math.sign(front.z)
    const into = Math.max(outX && rider.vx * Math.sign(outX), outZ && rider.vz * Math.sign(outZ))

    rider.x -= outX
    rider.z -= outZ
    if (outX && rider.vx * outX > 0) rider.vx = 0
    if (outZ && rider.vz * outZ > 0) rider.vz = 0
    Object.assign(prop, { x: rider.x + sin * 0.5, y: 0, z: rider.z + cos * 0.5, yaw: rider.facing })

    if (into > smash) {
      match.rock(rider, rider.facing + Math.PI, 2.6)
      prop.release(-sin * into * 0.35, 0, -cos * into * 0.35)
      this.crash(match, prop, into)
      return
    }
    if (prop.left <= 0) {
      match.rock(rider, rider.facing, speed * 0.4)
      this.wreck(match, prop)
      return
    }
    if (speed > ram && this.bowl(match, prop, rider, front)) {
      rider.vx *= 0.72
      rider.vz *= 0.72
    }
  }

  private bowl(match: Match, prop: Prop, by: Player, at: { x: number; z: number }) {
    let any = false
    for (const rival of match.rivals(by)) {
      if (!rival.standing || rival.shield > 0 || rival.y > 0.7 || rival.distance(at) > 0.78) continue
      const way = prop.state === 'ridden' ? by.facing : Math.atan2(prop.vx, prop.vz)
      match.floor(rival, way + (rival.offAxis(at) > 0 ? 0.4 : -0.4), 7)
      any = true
    }
    return any
  }

  private crash(match: Match, prop: Prop, speed: number) {
    this.tell(match, 'crash', prop, speed)
    if (--prop.uses <= 0) this.wreck(match, prop)
  }

  private wreck(match: Match, prop: Prop) {
    this.tell(match, 'wreck', prop)
    this.remove(prop)
  }

  // Something this player could pick up or climb onto from here.
  near(player: Player) {
    const free = this.list.filter(prop => prop.still && player.distance(prop) < (prop.kind === 'ring' || prop.kind === 'parasol' ? 0.95 : 1.15))
    return free.sort((a, b) => player.distance(a) - player.distance(b))[0] ?? null
  }

  take(match: Match, player: Player) {
    const prop = this.near(player)
    if (!prop) return
    prop.owner = prop.by = player
    if (prop.kind === 'trolley') {
      player.ride = prop
      Object.assign(prop, { state: 'ridden', left: journey })
    } else {
      player.prop = prop
      prop.state = 'held'
    }
    this.tell(match, prop.kind === 'trolley' ? 'mount' : 'take', prop, 0, player)
  }

  // Throws a ring or an air bed flat, at the closest rival who is more or less in front.
  hurl(match: Match, player: Player) {
    const prop = player.prop!
    const targets = match.rivals(player).filter(rival => rival.standing && Math.abs(player.offAxis(rival)) < 0.7 && player.distance(rival) < 8)
    const target = targets.sort((a, b) => player.distance(a) - player.distance(b))[0]
    if (target) player.facing = player.bearing({ x: target.x + target.vx * 0.12, z: target.z + target.vz * 0.12 })

    const speed = 11.5
    prop.release(Math.sin(player.facing) * speed + player.vx * 0.3, 1.9, Math.cos(player.facing) * speed + player.vz * 0.3)
    if (player.y === 0) player.begin('pass')
    this.tell(match, 'hurl', prop, 0, player)
  }

  // Throws a parasol at the hoops the other side scores in, timed like a jump shot.
  plant(match: Match, player: Player) {
    const prop = player.prop!
    const side = other(player.side)
    const target = match.target(side, player.high)
    const late = player.t - player.peak
    const sigma = spread(match, player, late, target, side)
    const [dx, dz] = [match.random.normal() * sigma, match.random.normal() * sigma]
    const end = side === 0 ? 1 : -1
    const at = target ?? { x: end * (halfLength - 1.6), y: 3.6, z: 0 }

    prop.toss({ x: at.x + dx, y: at.y, z: at.z + dz }, 0.6 + 0.07 * player.distance(at))
    if (target && !target.shut && Math.hypot(dx, dz) < 0.32) prop.hoop = target
    player.action = 'jump'
    player.struck = true
    this.tell(match, 'hurl', prop, Math.abs(late) < player.knack ? 1 : 0, player)
  }

  private bed(player: Player) {
    return this.list.find(prop => prop.kind === 'airbed' && prop.still && player.distance(prop) < bedSize)
  }

  // A jump from an air bed. Returns whether there was one underfoot.
  jump(match: Match, player: Player) {
    const prop = this.bed(player)
    if (!prop) return false
    player.blast(bounce)
    this.tell(match, 'boing', prop, 0, player)
    match.cue('launch', player)
    if (--prop.uses <= 0) {
      this.tell(match, 'burst', prop)
      this.remove(prop)
    }
    return true
  }

  springs(player: Player) {
    return this.bed(player) !== undefined
  }

  // Struggling loosens a ring.
  struggle(match: Match, player: Player) {
    const prop = player.ring!
    prop.left -= wriggle
    this.tell(match, 'wriggle', prop, 0, player)
  }
}
