import { profile } from './profile.ts'
import { awp } from './simulation/firearm.ts'
import type { WeaponAction } from './simulation/inventory.ts'
import { tick } from './simulation/player.ts'
import type { Command, Round } from './simulation/round.ts'

const weaponKeys: Record<string, WeaponAction> = {
  Digit1: 'primary', Digit2: 'secondary', Digit3: 'knife', Digit4: 'cycle', Digit5: 'device',
  Digit6: 'he', Digit7: 'flash', Digit8: 'smoke', KeyQ: 'last', KeyG: 'drop',
}

const bindings = new Set([
  ...Object.keys(weaponKeys),
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyV', 'KeyC', 'KeyR', 'Tab', 'Space', 'KeyM', 'KeyP', 'Escape',
  'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyE', 'KeyB', 'Enter', 'KeyI',
])

// What the feet do goes on while the shop is open.
const walking = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight'])

export class Controls {
  private canvas: HTMLCanvasElement
  private game: Round | undefined
  private keys = new Set<string>()
  private locked = false
  private browsing = false
  // The pointer went to the shop and has not come back yet.
  private lent = false
  private unavailable: (reason: unknown) => void
  private tapped = false
  private alternate = false
  private cancelled = false
  private jump = false
  private reload = false
  private action: WeaponAction | undefined

  constructor(canvas: HTMLCanvasElement, pause: () => void, sound: () => void, diagnostics: () => void, prepare: (deploy: boolean) => void,
    lockChanged: (failed: boolean) => void) {
    this.canvas = canvas

    this.unavailable = (reason: unknown) => {
      if (!this.game || this.locked) return
      console.warn('Signal Break mouse lock unavailable', reason)
      lockChanged(true)
    }
    document.addEventListener('pointerlockerror', this.unavailable)
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked
      this.locked = document.pointerLockElement === canvas
      if (this.locked) {
        this.lent = false
        if (!this.game) document.exitPointerLock()
        lockChanged(false)
      } else if (wasLocked && this.game && !this.browsing) pause()
    })

    canvas.addEventListener('mousemove', event => {
      if (!this.game?.human.health) return
      const sensitivity = profile.sensitivity * .000022 * this.lookScale
      this.game.player.look(event.movementX * sensitivity, -event.movementY * sensitivity)
    })
    canvas.addEventListener('mousedown', event => {
      // A shop that closes by itself may have to wait for a click to lock it again.
      if (this.lent && this.game) this.lock()
      if (!this.game?.human.health) return
      if (event.button === 0) {
        this.keys.add('primary')
        this.tapped = true
      } else if (event.button === 2) {
        this.keys.add('secondary')
        this.alternate = true
      }
    })
    window.addEventListener('mouseup', event => {
      if (event.button === 0) this.keys.delete('primary')
      if (event.button === 2) this.keys.delete('secondary')
    })
    canvas.addEventListener('contextmenu', event => event.preventDefault())
    canvas.addEventListener('pointercancel', () => this.clear())
    window.addEventListener('keydown', event => {
      if (!this.game || !(this.browsing ? walking : bindings).has(event.code) || event.metaKey || event.altKey) return
      if (event.code === 'KeyI' && event.ctrlKey) return
      event.preventDefault()
      if (event.repeat) return
      if (event.code === 'Escape' || event.code === 'KeyP') return pause()
      if (event.code === 'KeyM') return sound()
      if (event.code === 'KeyI') return diagnostics()
      if (event.code === 'KeyB' || event.code === 'Enter') return prepare(event.code === 'Enter')
      const action = weaponKeys[event.code]
      if (action) this.action = action
      if (event.code === 'KeyR') this.reload = true
      if (event.code === 'KeyF') this.tapped = true
      if (event.code === 'KeyV') this.alternate = true
      if (event.code === 'Space') this.jump = true
      this.keys.add(event.code)
    })
    window.addEventListener('keyup', event => this.keys.delete(event.code))
  }

  enter(game: Round) {
    this.bind(game)
    this.lock()
  }

  private lock() {
    this.canvas.focus({ preventScroll: true })
    if (!this.canvas.requestPointerLock) return this.unavailable('Pointer Lock API unavailable')
    this.canvas.requestPointerLock()?.catch((error: unknown) => {
      if (!(error instanceof DOMException || error instanceof TypeError)) throw error
      this.unavailable(error)
    })
  }

  bind(game: Round) {
    // Keep a held scoreboard open across the change of sides, not combat inputs.
    const board = this.scoreboard
    this.clear()
    if (board) this.keys.add('Tab')
    this.game = game
  }

  // Lend the pointer to the shop, and take it back.
  browse(open: boolean) {
    this.browsing = open
    if (!open) return this.lock()
    for (const key of this.keys) if (!walking.has(key)) this.keys.delete(key)
    this.tapped = this.alternate = this.reload = this.jump = false
    this.cancelled = true
    this.lent = this.locked
    document.exitPointerLock()
  }

  leave() {
    this.browsing = false
    this.clear()
    this.game = undefined
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  private clear() {
    this.keys.clear()
    this.action = undefined
    this.cancelled = true
    this.tapped = this.alternate = this.reload = this.jump = false
  }

  get scoreboard() { return this.keys.has('Tab') }

  private get lookScale() {
    return this.game?.scoped ? awp.zoomFov[this.game.inventory.scopeLevel] / awp.zoomFov[0] : 1
  }

  command(): Command {
    const keys = this.keys
    const delta = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
    const angle = 2.3 * this.lookScale * tick
    if (this.game?.human.health) this.game.player.look(delta('ArrowRight', 'ArrowLeft') * angle, delta('ArrowUp', 'ArrowDown') * angle)
    const command: Command = {
      forward: delta('KeyW', 'KeyS'),
      right: delta('KeyD', 'KeyA'),
      walk: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      crouch: keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC'),
      jump: this.jump,
      use: keys.has('KeyE'),
      fire: this.tapped || keys.has('primary') || keys.has('KeyF'),
      firePressed: this.tapped,
      reload: this.reload,
      aim: this.alternate || keys.has('secondary') || keys.has('KeyV'),
      aimPressed: this.alternate,
      cancelThrow: this.cancelled,
    }
    if (this.action) command.action = this.action

    // Preserve even clicks released between consecutive simulation ticks.
    this.action = undefined
    this.tapped = this.alternate = this.cancelled = this.reload = this.jump = false
    return command
  }
}
