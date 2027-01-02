import type { Point, Solid } from './maps/geometry.ts'
import { trace } from './simulation/collision.ts'
import { keysDown, type Device } from './simulation/device.ts'
import type { GearEvent } from './simulation/drops.ts'
import type { Firearm, WeaponName } from './simulation/firearm.ts'
import type { Bounce } from './simulation/flight.ts'
import type { Gear } from './simulation/inventory.ts'
import type { Strike } from './simulation/knife.ts'
import { tick, type Player } from './simulation/player.ts'
import { gravest, type GrenadeEvent, type Round, type Shot } from './simulation/round.ts'

// Number of interchangeable takes per cue, saved as assets/sounds/<cue>-<take>.m4a.
// The files share one loudness, so the gains in this module are the mix.
export const takes = {
  usp: 2, 'desert-eagle': 2, 'ak-47': 3, m4a4: 2, awp: 2,
  'pistol-out': 1, 'pistol-in': 1, 'pistol-slide': 1, 'ak-out': 1, 'ak-in': 1, 'ak-charge': 1,
  'm4-out': 1, 'm4-in': 1, 'm4-charge': 1, 'awp-out': 1, 'awp-in': 1, 'bolt-open': 1, 'bolt-lock': 1,
  'hit-stone': 3, 'hit-metal': 3, 'hit-wood': 2, casing: 3, body: 1, armor: 1, kill: 1, hurt: 1,
  slash: 2, stab: 1, flesh: 2, 'blade-stone': 1, 'blade-metal': 1, 'knife-draw': 1,
  throw: 1, bounce: 2, he: 1, flash: 1, smoke: 1,
  keypad: 1, armed: 1, beep: 1, defused: 1, detonation: 1,
  step: 6, land: 1, draw: 1, 'draw-rifle': 1, drop: 1, grab: 1,
} as const

type Cue = keyof typeof takes

const recordings = Object.entries(takes).flatMap(([cue, count]) => Array.from({ length: count }, (_, i) => `${cue}-${i + 1}`))

const reports: Record<WeaponName, readonly [Cue, gain: number]> = {
  USP: ['usp', .75], 'Desert Eagle': ['desert-eagle', 1.3], 'AK-47': ['ak-47', 1], M4A4: ['m4a4', .92], AWP: ['awp', 1.6],
}

// The main contact of each recording, `lead` seconds into the clip, lands on
// this fraction of the reload in render/hands/reload.ts.
type Contact = readonly [Cue, gain: number, at: number, lead: number]
const pistol: readonly Contact[] = [['pistol-out', .25, .18, .026], ['pistol-in', .33, .56, .208], ['pistol-slide', .36, .805, .054]]
const reloads: Record<WeaponName, readonly Contact[]> = {
  USP: pistol, 'Desert Eagle': pistol,
  'AK-47': [['ak-out', .25, .17, .108], ['ak-in', .33, .555, .178], ['ak-charge', .3, .825, .308]],
  M4A4: [['m4-out', .25, .17, .01], ['m4-in', .33, .555, .05], ['m4-charge', .36, .825, .268]],
  AWP: [['awp-out', .25, .15, .022], ['awp-in', .33, .49, .146], ['bolt-open', .32, .7, .292], ['bolt-lock', .34, .84, .012]],
}

const vary = () => .97 + .06 * Math.random()

class Mixer {
  readonly context = new AudioContext()
  readonly master = this.context.createGain()
  // A name without a clip is still downloading.
  private readonly clips = new Map<string, AudioBuffer | undefined>()
  private readonly last = new Map<Cue, number>()

  constructor() {
    const limiter = this.context.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 5
    this.master.connect(limiter).connect(this.context.destination)
  }

  // Resuming or unmuting calls this again to retry only what is missing.
  async load() {
    const loaded = await Promise.all(recordings.map(name => this.clips.has(name) || this.download(name)))
    return !loaded.includes(false)
  }

  private async download(name: string) {
    this.clips.set(name, undefined)
    try {
      const response = await fetch(new URL(`../assets/sounds/${name}.m4a?no-inline`, import.meta.url))
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      this.clips.set(name, await this.context.decodeAudioData(await response.arrayBuffer()))
      return true
    } catch (error) {
      this.clips.delete(name)
      console.warn(`Could not load Signal Break sound ${name}`, error)
      return false
    }
  }

  // `part` is where to start in the clip and how much of it to play, in seconds.
  play(cue: Cue, gain: number, pan = 0, { delay = 0, rate = vary(), cutoff = 0, part = [] as readonly number[] } = {}) {
    // Avoid repeating a take back to back.
    const count = takes[cue]
    let take = Math.floor(Math.random() * count)
    if (take === this.last.get(cue)) take = (take + 1) % count
    this.last.set(cue, take)
    const clip = this.clips.get(`${cue}-${take + 1}`)
    if (!clip) return

    const ctx = this.context
    const source = ctx.createBufferSource()
    source.buffer = clip
    source.playbackRate.value = rate
    let output: AudioNode = source
    if (cutoff) {
      const lowpass = ctx.createBiquadFilter()
      lowpass.frequency.value = cutoff
      output = source.connect(lowpass)
    }
    const level = ctx.createGain()
    level.gain.value = gain
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.min(1, Math.max(-1, pan))
    output.connect(level).connect(panner).connect(this.master)
    source.start(ctx.currentTime + delay, ...part)
  }
}

let mixer: Mixer | undefined

export function sound(enabled: boolean, onError: () => void) {
  if (!enabled) {
    if (mixer) mixer.master.gain.value = 0
    return
  }
  if (!window.AudioContext) return onError()
  try {
    mixer ??= new Mixer()
    mixer.master.gain.value = 1
    void mixer.load().then(complete => { if (!complete) onError() })
    mixer.context.resume().catch((error: unknown) => {
      if (!(error instanceof DOMException)) throw error
      console.warn('Could not resume Signal Break audio', error)
      onError()
    })
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn('Could not create Signal Break audio', error)
    onError()
  }
}

type Listener = Pick<Player, 'position' | 'yaw' | 'eye'>

function source(player: Listener, point: Point) {
  const dx = point.x - player.position.x
  const dz = point.z - player.position.z
  const distance = Math.max(1, Math.hypot(dx, dz))
  const pan = (dx * Math.cos(player.yaw) + dz * Math.sin(player.yaw)) / distance
  return { pan, distance }
}

export function gunshot(player: Player, shot: Shot) {
  if (!mixer?.master.gain.value) return
  const [report, gain] = reports[shot.weapon]
  mixer.play(report, gain)
  const wound = gravest(shot), mark = shot.marks[0]
  if (wound) {
    // Confirm a hit at any range, just behind the report and loud enough to clear it.
    const { health, absorbed } = wound.impact
    const { pan } = source(player, wound.point)
    mixer.play(health ? absorbed ? 'armor' : 'body' : 'kill', gain * (health ? .47 : .6), pan, { delay: .063 })
  } else if (mark) {
    const { pan, distance } = source(player, mark.point)
    mixer.play(`hit-${mark.material}`, .5 / (1 + .042 * distance), pan, { delay: .02 + distance / 340 })
  }
}

export function nearbyFire(player: Listener, origin: Point, shot: Shot, hit: boolean) {
  if (!mixer?.master.gain.value) return
  const { pan, distance } = source(player, origin)
  const [cue, gain] = reports[shot.weapon]
  // Distance dulls the crack as well as lowering the level.
  mixer.play(cue, 1.05 * gain / (1 + .065 * distance), pan, { cutoff: 14000 / (1 + distance / 14) })
  if (hit) mixer.play('hurt', .9, pan * .3, { delay: .02 })
}

export function casingSound(player: Listener, hit: Bounce & { position: Point }) {
  if (!mixer?.master.gain.value) return
  const { pan, distance } = source(player, hit.position)
  const pitch = { metal: 1.12, stone: 1, wood: .84 }[hit.material]
  mixer.play('casing', Math.min(.15, hit.speed * .03) / (1 + distance * .44), pan, { rate: pitch * vary() })
}

export function knifeSound(player: Listener, strike: Strike) {
  if (!mixer?.master.gain.value) return
  const { pan, distance } = source(player, strike.point)
  const level = Math.max(0, 1 - distance / 16) / (1 + distance * .14)
  if (!level) return
  mixer.play(strike.cut, level * .27, pan)
  const { impact, surface } = strike
  const contact = impact ? 'flesh' : surface === 'wood' ? 'hit-wood' : surface && `blade-${surface}` as const
  if (contact) mixer.play(contact, level * (impact ? .75 : .55), pan, { delay: .026 })
}

export function grenadeSound(player: Listener, { type, grenade, impact }: GrenadeEvent) {
  if (!mixer?.master.gain.value) return
  const { position, kind } = grenade
  const { pan, distance } = source(player, position)
  const level = 1 / (1 + distance * .07)
  if (type === 'throw') mixer.play('throw', level * .21, pan)
  else if (type === 'bounce') mixer.play('bounce', level * .25, pan)
  else {
    mixer.play(kind, level * { he: 2.1, flash: 1.3, smoke: .45 }[kind], pan)
    if (impact) mixer.play(impact.health ? 'body' : 'kill', .45, pan, { delay: .15 })
  }
}

export function deviceSound(listener: Listener, device: Device) {
  const { state, operator, elapsed, signal } = device
  const typed = operator && state.kind === 'carried' && keysDown(elapsed) > keysDown(elapsed - tick)
  if (!mixer?.master.gain.value || (!signal && !typed)) return
  const { pan, distance } = source(listener, device.position)
  const level = .7 / (1 + .11 * distance)
  // Electronic tones keep their exact pitch. The first one of the recording
  // stands for a single key.
  if (typed) mixer.play('keypad', level * .95, pan, { rate: 1, part: [.09, .2] })
  switch (signal) {
    case 'armed':
    case 'defused':
      mixer.play(signal, .38, 0, { rate: 1 })
      break
    case 'beep':
      mixer.play('beep', level * .9, pan, { rate: 1 })
      break
    case 'detonated':
      mixer.play('detonation', 2, pan * .5)
      break
    case 'defuse':
      mixer.play('keypad', level * .95, pan, { rate: 1 })
      break
    case 'recover':
      mixer.play('grab', level * .8, pan)
      break
    case 'drop':
      mixer.play('throw', level * .5, pan)
      break
    case 'land':
      mixer.play('drop', level * .6, pan)
  }
}

// Guns and canisters that are thrown, hit the ground or find somebody.
export function gearSound(listener: Listener, { type, position, speed = 0 }: GearEvent) {
  if (!mixer?.master.gain.value) return
  const { pan, distance } = source(listener, position), level = 1 / (1 + .11 * distance)
  if (type === 'throw') mixer.play('throw', .2 * level, .5 * pan)
  else if (type === 'take') mixer.play('grab', .2 * level, pan)
  else if (speed > 1.5) mixer.play('drop', Math.min(.3, .06 * speed) * level, pan)
}

export function footstep(stride: number, speed: number) {
  if (!mixer?.master.gain.value || speed < 1) return
  mixer.play('step', .018 * speed, Math.cos(stride) * .28)
}

export function landing() {
  if (!mixer?.master.gain.value) return
  mixer.play('land', .12)
}

// A landing that hurts, by what it costs.
export function bruising(damage: number) {
  if (!mixer?.master.gain.value) return
  mixer.play('land', Math.min(.6, .2 + .01 * damage))
  mixer.play('hurt', .7, 0, { delay: .03 })
}

export function squadSteps(game: Round, world: readonly Solid[]) {
  if (!mixer?.master.gain.value) return
  const eye = game.viewer.body.eye
  for (const bot of game.bots) {
    if (!bot.stepped || !bot.health) continue
    const x = bot.position.x - eye.x
    const z = bot.position.z - eye.z
    const y = bot.position.y + .32 - eye.y
    const distance = Math.hypot(x, y, z)
    if (distance > 24) continue

    // Use the vector to the foot as a segment: t = 1 is the sound source.
    const barrier = trace(world, eye, { x, y, z })
    const muffled = barrier && barrier.distance < 1
    const pan = (x * Math.cos(game.yaw) + z * Math.sin(game.yaw)) / distance
    const level = (1 - distance / 24) * .2 / (1 + .12 * distance)
    if (muffled) mixer.play('step', level * .25, pan, { cutoff: 700 })
    else mixer.play('step', level, pan)
  }
}

export function changeWeapon(held: Gear) {
  if (!mixer?.master.gain.value) return
  if (held === 'knife') mixer.play('knife-draw', .2, .15)
  else if (held === 'primary') mixer.play('draw-rifle', .18)
  else if (held === 'secondary') mixer.play('draw', .18, .12)
  else mixer.play('grab', .16, -.17)
}

export function boltSound(event: 'eject' | 'lock') {
  if (!mixer?.master.gain.value) return
  if (event === 'eject') mixer.play('bolt-open', .32, .25)
  else mixer.play('bolt-lock', .34, .2)
}

export function magazine(gun: Firearm, time: number, previous: number) {
  if (!mixer?.master.gain.value) return
  if (time > previous) return mixer.play('grab', .1, -.17)
  for (const [cue, gain, at, lead] of reloads[gun.spec.name]) {
    // A pistol's slide only runs home if the last shot had locked it back.
    if (cue === 'pistol-slide' && gun.ammo) continue
    const start = (1 - at) * gun.spec.reloadTime + lead
    if (previous > start && time <= start) mixer.play(cue, gain, -.1, { rate: 1 })
  }
}
