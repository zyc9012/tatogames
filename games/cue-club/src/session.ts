import type { Call } from './game.ts'
import { Match } from './match.ts'
import { ball, maxElevation, offTable } from './physics.ts'
import { Practice } from './practice.ts'
import { profile } from './profile.ts'
import { sound } from './sound.ts'
import { adjustSpin, Stroke, type Aim } from './stroke.ts'
import { clamp, type Point } from './table.ts'
import type { View } from './view.ts'

export type State = 'ready' | 'playing' | 'paused' | 'edit' | 'handoff'
export type Gesture = 'aim' | 'spin' | 'elevate' | 'stroke' | 'pan' | 'zoom' | 'move' | 'call'
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export class Session {
  private practices = { eight: new Practice(), nine: new Practice('nine'), snooker: new Practice('snooker') }
  match: Match | null = null
  state: State = 'ready'
  gesture: Gesture = 'aim'
  top = false
  fine = false
  free: { point: Point; camera: Aim } | null = null
  stroke = new Stroke()

  cursor = { x: 0, y: 0 }
  draft: Call = { ball: null, pocket: null }
  selected: number | null = null
  candidate: Point | null = null
  blocked = false
  note: 'saved' | 'loaded' | 'needCall' | 'wrongCall' | 'noHand' | 'noBreakCall' | 'blocked' | 'behindOnly' |
    'noNineCall' | 'noPush' | 'needColour' | 'noColour' | 'insideD' | 'noDHand' | 'noJump' | null = null

  private age = 0
  private rise = 0

  get practice() {
    return this.practices[profile.discipline]
  }

  get game() {
    return this.match ?? this.practice
  }

  get overhead() {
    return this.top || this.state === 'edit' || this.gesture === 'call' || this.gesture === 'move'
  }

  get animating() {
    return this.state === 'playing' && (this.game.rolling || this.rise > 0)
  }

  cancel() {
    this.gesture = 'aim'
    this.selected = this.candidate = null
    this.blocked = this.fine = false
    this.stroke = new Stroke()
  }

  resetView() {
    this.cancel()
    this.note = this.free = null
    this.age = this.rise = 0
  }

  reset(undo = false) {
    if (this.match || (undo && !this.practice.previous)) return
    if (undo) this.practice.undo()
    else this.practices[profile.discipline] = new Practice(profile.discipline)

    this.resetView()
    if (!undo) this.top = false
  }

  begin(action: Gesture) {
    if (action === 'stroke' && this.free) {
      this.free = null
      this.cancel()
      return
    }

    if (this.gesture !== 'aim' || this.game.rolling) return
    if (this.free && action !== 'pan' && action !== 'zoom') return

    this.note = null
    if (action === 'call' && this.game.discipline === 'nine') {
      this.note = 'noNineCall'
      return
    }
    if (action === 'call' && this.game.table.snooker && !this.match?.frame?.canNominate) {
      this.note = 'noColour'
      return
    }
    if (this.match) {
      if (!this.match.active) return
      if (action === 'stroke' && !this.match.canStrike) this.note = this.match.frame ? 'needColour' : 'needCall'
      if (action === 'move' && !this.match.hand) this.note = this.match.frame ? 'noDHand' : 'noHand'
      if (action === 'call' && this.match.breaking && !this.match.frame) this.note = 'noBreakCall'
      if (this.note) return
    }

    this.gesture = action
    this.rise = 0
    if (!this.match) this.practice.result = null

    if (action === 'stroke') this.stroke = new Stroke()
    if (action === 'call') this.draft = { ball: null, pocket: null }
    if (action === 'move') this.selected = 0
    if (action === 'pan') {
      this.top = false
      const { x, z } = this.game.cue
      this.free ??= { point: { x, z }, camera: { ...this.game.aim } }
    }
  }

  finish(action: Gesture) {
    if (this.gesture !== action) return

    if (action === 'move') this.drop()
    if (action === 'call') this.note = null
    this.gesture = 'aim'
  }

  toggleJump() {
    if (this.gesture !== 'aim' || this.free || this.game.rolling) return
    if (this.game.table.snooker) {
      this.note = 'noJump'
      return
    }

    this.note = null
    if (!this.match) this.practice.result = null
    this.game.aim.jump = !this.game.aim.jump
  }

  move(dx: number, dy: number, now: number) {
    if (this.game.rolling) return
    const camera = this.free?.camera ?? this.game.aim
    const scale = profile.sensitivity * (this.fine ? 0.12 : 1)

    switch (this.gesture) {
      case 'stroke': {
        const speed = this.stroke.move(dy, now, profile.power)
        if (!speed) return

        this.age = 0
        this.game.strike(speed, profile.spinStrength)
        this.gesture = 'aim'
        sound('cue', speed, 0)
        break
      }

      case 'spin':
        adjustSpin(camera, dx * scale, dy * scale, this.game.cue, this.game.table)
        break

      case 'elevate': {
        const from = dy < 0 ? this.game.shotAim().elevation : camera.elevation
        camera.elevation = Math.min(maxElevation, Math.max(0, from - dy * scale * Math.PI / 360))
        break
      }

      case 'pan': {
        const { halfWidth, halfLength } = this.game.table
        const { point } = this.free!
        const sin = Math.sin(camera.angle)
        const cos = Math.cos(camera.angle)
        const ratio = camera.distance * scale * 0.0015

        point.x = clamp(point.x + (dx * cos - dy * sin) * ratio, halfWidth)
        point.z = clamp(point.z + (dy * cos + dx * sin) * ratio, halfLength)
        break
      }

      case 'zoom':
        camera.distance = Math.max(0.46, Math.min(2.1, camera.distance * Math.exp(dy * 0.004)))
        break

      case 'aim':
        if (dx && !this.free) {
          this.note = null
          if (!this.match) this.practice.result = null
        }
        camera.angle += dx * 0.00225 * scale
        if (!this.overhead) {
          const change = dy * 0.0026 * scale * (profile.invert ? -1 : 1)
          camera.tilt = Math.max(0.098, Math.min(1.45, camera.tilt - change))
        }
        break
    }
  }

  pointAt(view: View, x: number, y: number) {
    this.cursor.x = Math.max(0, Math.min(innerWidth, x))
    this.cursor.y = Math.max(0, Math.min(innerHeight, y))
    const point = view.unproject(this.cursor.x, this.cursor.y)

    if (this.selected !== null) {
      this.candidate = point
      this.blocked = !this.game.canPlace(this.selected, point)
    }

    return point
  }

  drop() {
    this.note = null
    if (this.selected !== null && this.candidate && !this.game.place(this.selected, this.candidate)) {
      this.note = this.placementError
    }
    this.selected = this.candidate = null
    this.blocked = false
  }

  get placementError() {
    if (this.match?.hand === 'd') return 'insideD'
    return this.match?.hand === 'head' ? 'behindOnly' : 'blocked'
  }

  pick(point: Point) {
    const distance = (b: Point) => Math.hypot(b.x - point.x, b.z - point.z)
    const nearest = this.game.balls.filter(b => b.pocket === null).sort((a, b) => distance(a) - distance(b))[0]
    return nearest && distance(nearest) < this.game.table.radius * 1.28 ? nearest.id : null
  }

  selectColour(id: number | null) {
    if (!this.match?.frame || this.free || this.game.rolling ||
      (this.gesture !== 'aim' && this.gesture !== 'call')) return

    if (!this.match.nominateColour(id)) {
      this.note = this.match.frame.canNominate ? 'wrongCall' : 'noColour'
      return
    }
    this.note = null
    this.finish('call')
  }

  nominate(point: Point) {
    if (this.gesture !== 'call') return
    const id = this.pick(point)
    if (this.match?.frame) return this.selectColour(id || null)
    const pocket = this.game.table.pockets.findIndex(p => Math.hypot(point.x - p.x, point.z - p.z) < p.lip * 1.27)

    this.note = null
    if (id && this.match && !this.match.canCall(id)) {
      this.note = 'wrongCall'
      return
    }

    // Keep the previous call until both clicks are complete. Empty cloth
    // explicitly clears it; cancelling the picker leaves it untouched.
    if (id || pocket !== -1) {
      if (id) this.draft.ball = id
      else this.draft.pocket = pocket
      if (this.draft.ball === null || this.draft.pocket === null) return
      this.game.call = this.draft
    } else {
      this.game.call = { ball: null, pocket: null }
    }

    if (this.match) this.match.safety = false
    this.finish('call')
  }

  draw(view: View, seconds: number) {
    const { game } = this
    game.spinStrength = profile.spinStrength

    if (this.state === 'playing' && game.rolling) {
      this.age += seconds
      game.advance(seconds, hit => sound(hit.target === offTable ? 'rail' : hit.type, hit.speed,
        game.balls[hit.ball]!.x / game.table.halfWidth, hit.clusterSize))

      if (profile.follow && !reduced.matches && this.age > 0.36) {
        this.rise = Math.min(1, this.rise + seconds / 1.14)
      }
    } else if (this.state === 'playing') {
      this.rise = Math.max(0, this.rise - seconds / 0.55)
    }

    const aim = this.free?.camera ?? game.shotAim()
    const focus = this.free?.point ?? game.shotOrigin
    let pull: number | null = null

    if (game.rolling) {
      if (this.age < 0.18) pull = -0.008 - Math.min(0.13, game.speed * this.age * 0.33)
    } else if (!this.free && this.state !== 'edit' && this.state !== 'handoff' &&
      this.gesture !== 'call' && this.gesture !== 'move' && !this.rise) {
      pull = this.gesture === 'stroke' ? this.stroke.pull * 0.0011 : 0
    }

    let balls = game.balls
    if (this.selected !== null && this.candidate && !this.blocked) {
      balls = balls.slice()
      balls[this.selected] = ball(this.selected, this.candidate.x, this.candidate.z)
    }

    view.draw(balls, focus, aim, this.overhead, pull, this.rise ** 2 * (3 - 2 * this.rise), game.table)
  }
}
