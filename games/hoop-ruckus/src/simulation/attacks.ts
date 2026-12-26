import type { Match } from './match.ts'
import type { Player } from './player.ts'
import type { AttackId, Stance } from './roster.ts'

export interface Attack {
  // Seconds between which it can connect, and until control returns.
  from: number
  to: number
  lasts: number
  // Metres it reaches from body to body, and radians to either side of straight ahead.
  reach: number
  arc: number
  // Metres per second it carries the attacker forward.
  lunge: number
  // How hard it pushes, before either player's power counts, and how high it throws.
  force: number
  lift: number
  // Chance to knock the ball from someone standing steady.
  strips: number
  // Takes them off their feet whatever their size.
  floors?: boolean
  // Hits everyone in reach rather than one of them.
  wide?: boolean
  // Passes under anyone with their feet off the floor.
  low?: boolean
  // Leaves the attacker on the floor after a miss.
  flops?: boolean
}

export const attacks: Record<AttackId, Attack> = {
  // Standing
  shove: { from: 0.04, to: 0.22, lasts: 0.42, reach: 1, arc: 1, lunge: 5.6, force: 3.6, lift: 0, strips: 0 },
  bump: { from: 0.06, to: 0.2, lasts: 0.44, reach: 0.92, arc: 1.5, lunge: 4.2, force: 4.5, lift: 0, strips: 0 },
  swat: { from: 0.05, to: 0.17, lasts: 0.36, reach: 1.2, arc: 0.85, lunge: 3.4, force: 2.4, lift: 0, strips: 0.45 },

  // Running
  tackle: { from: 0.04, to: 0.22, lasts: 0.42, reach: 1, arc: 1, lunge: 7.6, force: 5.8, lift: 0, strips: 1 },
  slide: { from: 0.05, to: 0.36, lasts: 0.62, reach: 0.95, arc: 0.8, lunge: 8.2, force: 2.8, lift: 1.4, strips: 1, floors: true, low: true },
  dive: { from: 0.05, to: 0.3, lasts: 0.4, reach: 1.15, arc: 0.9, lunge: 9.2, force: 6.4, lift: 1, strips: 1, flops: true },

  // In the air. A stomp only connects when it lands.
  stomp: { from: 9, to: 9, lasts: 1.2, reach: 1.45, arc: Math.PI, lunge: 0, force: 4.2, lift: 0.8, strips: 0.5, wide: true, low: true },
  kick: { from: 0.05, to: 0.34, lasts: 1.2, reach: 1.1, arc: 0.8, lunge: 6.6, force: 5, lift: 1, strips: 0.8 },
  whirl: { from: 0.04, to: 0.4, lasts: 1.2, reach: 1.05, arc: Math.PI, lunge: 2.4, force: 3.4, lift: 0, strips: 0.4, wide: true },

  // Rising out of a crouch
  heave: { from: 0.04, to: 0.2, lasts: 0.5, reach: 0.98, arc: 1.1, lunge: 3.6, force: 1.4, lift: 6.4, strips: 1, floors: true },
  sweep: { from: 0.05, to: 0.26, lasts: 0.52, reach: 1.25, arc: Math.PI, lunge: 1, force: 1.6, lift: 1.6, strips: 1, floors: true, wide: true, low: true },
  spring: { from: 0.03, to: 0.26, lasts: 0.44, reach: 1.05, arc: 0.9, lunge: 9, force: 5.6, lift: 0.6, strips: 0.9 },
}

// Seconds after landing or getting up in which the attack button means a rising attack.
export const crouch = 0.3

export function stance(player: Player): Stance {
  if (player.y > 0.02) return 'air'
  if (player.crouch > 0) return 'rise'
  return player.running ? 'run' : 'stand'
}

export function strike(match: Match, player: Player) {
  // Lean into the closest rival in front, so a slightly wide angle still connects.
  let aim = player.facing
  let near = 1.9
  for (const rival of match.rivals(player)) {
    const distance = player.distance(rival)
    if (!rival.standing || distance >= near || Math.abs(player.offAxis(rival)) > 1.5) continue
    near = distance
    aim = player.bearing(rival)
  }

  player.attack = player.traits.attacks[stance(player)]
  const { lunge } = attacks[player.attack]
  player.facing = aim
  player.vx = Math.sin(aim) * lunge
  player.vz = Math.cos(aim) * lunge
  // A stomp drops like a stone, and a kick or a whirl hangs in the air a little.
  if (player.y > 0.02) player.vy = player.attack === 'stomp' ? -11 : Math.max(player.vy, 1.5)
  player.crouch = 0
  player.cooldown = 1.1
  player.begin('attack')
  match.cue('lunge', player)
}

// Whether an attack that is under way catches a rival right now.
export function connects(player: Player, rival: Player) {
  const { reach, arc, low } = attacks[player.attack]
  // Someone already stumbling can be hit again, which is how two players gang up.
  if (!rival.standing && rival.action !== 'stagger') return false
  if (rival.shield > 0 || rival.leap?.cannonball) return false

  // Someone hanging from a rim can be knocked off by the legs.
  const above = rival.y - player.y
  if (rival.action !== 'grab' && (above > (low ? 0.25 : 0.6) || above < -1.3)) return false
  // A charge has no guard from the side, and no opening from the front.
  if (rival.action === 'charge' && Math.abs(rival.offAxis(player)) < 0.75) return false
  return player.distance(rival) <= reach && Math.abs(player.offAxis(rival)) <= arc
}
