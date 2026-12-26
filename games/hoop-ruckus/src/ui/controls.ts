import type { Match } from '../simulation/match.ts'
import { idle, type Input } from '../simulation/player.ts'
import { boardOf, padOf, readPad, type Device, type PadState } from './devices.ts'
import { actionOf, type Keys } from './keys.ts'

const buttons = document.querySelectorAll<HTMLButtonElement>('[data-hold]')
const pad = document.querySelector<HTMLElement>('#stick')!
const base = pad.querySelector<HTMLElement>('.base')!
const knob = base.querySelector('i')!

// One person's hands: whatever they hold down on their own keys, screen or gamepad.
class Hands {
  readonly device: Device
  readonly held = new Map<string | number, string>()
  stick = { x: 0, z: 0, run: false }
  pads: PadState[] = []
  // What the match was last told.
  input: Input = idle

  constructor(device: Device) {
    this.device = device
  }

  get touches() {
    return this.device === 'solo' || this.device === 'touch'
  }

  read(): Input {
    const active = [...this.held.values()]

    // With opposite keys down, the newest one wins. Letting go restores the other.
    let x = 0
    let z = 0
    for (const action of active) {
      if (action === 'left') x = -1
      if (action === 'right') x = 1
      if (action === 'up') z = -1
      if (action === 'down') z = 1
    }

    const { stick, pads } = this
    const lead = pads.find(state => state.x || state.z)
    const press = (key: 'run' | 'shoot' | 'pass' | 'shove') => active.includes(key) || pads.some(state => state[key])
    return {
      x: x || stick.x || (lead?.x ?? 0), z: z || stick.z || (lead?.z ?? 0), run: stick.run || press('run'),
      shoot: press('shoot'), pass: press('pass'), shove: press('shove'),
    }
  }
}

let everyone = [new Hands('solo')]
// Changes since the last frame, oldest first, with when they happened (ms).
const changes: { at: number; hands: Hands; input: Input }[] = []

function sync(hands: Hands, at: number) {
  changes.push({ at, hands, input: hands.read() })
  if (!hands.touches) return
  const active = [...hands.held.values()]
  for (const button of buttons) button.classList.toggle('held', active.includes(button.dataset.hold!))
}

const toucher = () => everyone.find(hands => hands.touches) ?? null

function useTouch(enabled: boolean) {
  document.body.classList.toggle('touch', enabled && toucher() !== null)
}

function rest() {
  base.style.translate = ''
  knob.style.translate = ''
  base.classList.remove('active', 'running')
}

// Hands out one device to each person, and drops everything they were holding.
export function assign(list: readonly Device[]) {
  everyone = list.map(device => new Hands(device))
  release()
  if (list.length > 1) useTouch(list.includes('touch'))
}

export function release() {
  changes.length = 0
  for (const hands of everyone) {
    hands.held.clear()
    hands.stick = { x: 0, z: 0, run: false }
    // A button still down when play resumes is not a new press.
    hands.input = hands.read()
  }
  for (const button of buttons) button.classList.remove('held')
  rest()
}

export interface Handlers {
  playing: () => boolean
  keys: () => Keys
  // The person at this place in the list wants something else from their teammate.
  plan: (person: number) => void
  // Somebody pressed the menu button on a gamepad.
  menu: () => void
}

export const gamepads = () => (navigator.getGamepads?.() ?? []).filter(found => found?.connected) as Gamepad[]

// Menu buttons that were down the last time anybody looked, by gamepad.
const menus = new Map<number, boolean>()

// Notices the menu button of every gamepad, whether or not anyone plays with it.
function watchMenus({ menu }: Handlers) {
  for (const found of gamepads()) {
    const down = readPad(found, false).menu
    const before = menus.get(found.index)
    menus.set(found.index, down)
    if (down && before === false) menu()
  }
}

export function controls(handlers: Handlers) {
  const { playing, keys, plan } = handlers
  useTouch(matchMedia('(pointer: coarse)').matches)

  window.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') useTouch(true)
  })

  window.addEventListener('keydown', event => {
    if (!playing() || event.ctrlKey || event.metaKey || event.altKey) return
    everyone.forEach((hands, person) => {
      const board = boardOf(hands.device)
      const action = board && actionOf(keys()[board], event.code)
      if (!action) return
      event.preventDefault()
      if (event.repeat) return
      if (action === 'plan') {
        plan(person)
        return
      }
      hands.held.set(event.code, action)
      if (hands.touches) useTouch(false)
      sync(hands, event.timeStamp)
    })
  })

  window.addEventListener('keyup', event => {
    // With both Shift keys down, Windows only reports the last one to come up. Once
    // neither is held any more, nobody may be left running.
    const up = event.shiftKey ? [event.code] : [event.code, 'ShiftLeft', 'ShiftRight']
    for (const hands of everyone) {
      const before = hands.held.size
      for (const code of up) hands.held.delete(code)
      if (hands.held.size === before) continue
      // Some browsers click a focused button when the space bar comes up.
      event.preventDefault()
      sync(hands, event.timeStamp)
    }
  })

  // The stick appears under the thumb and follows it from there.
  let thumb: number | null = null
  let origin = { x: 0, y: 0 }

  pad.addEventListener('pointerdown', event => {
    if (!playing() || thumb !== null) return
    event.preventDefault()
    pad.setPointerCapture(event.pointerId)
    thumb = event.pointerId
    origin = { x: event.clientX, y: event.clientY }

    base.style.translate = ''
    const box = base.getBoundingClientRect()
    base.style.translate = `${event.clientX - box.left - box.width / 2}px ${event.clientY - box.top - box.height / 2}px`
    base.classList.add('active')
  })

  pad.addEventListener('pointermove', event => {
    const hands = toucher()
    if (event.pointerId !== thumb || !playing() || !hands) return
    const reach = base.offsetWidth * 0.42
    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    const distance = Math.hypot(dx, dy)
    const share = distance > reach ? reach / distance : 1
    knob.style.translate = `${dx * share}px ${dy * share}px`

    // Ignore the first few pixels and reach a full walk early. Pushing to the edge
    // runs, and easing off a little does not end the run by accident.
    const push = Math.min(1, Math.max(0, distance / reach - 0.18) / 0.35)
    const run = distance / reach > (hands.stick.run ? 0.78 : 0.96)
    hands.stick = distance ? { x: dx / distance * push, z: dy / distance * push, run } : { x: 0, z: 0, run: false }
    base.classList.toggle('running', run)
    sync(hands, event.timeStamp)
  })

  function drop(event: PointerEvent) {
    if (event.pointerId !== thumb) return
    thumb = null
    rest()
    const hands = toucher()
    if (!hands) return
    hands.stick = { x: 0, z: 0, run: false }
    sync(hands, event.timeStamp)
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pad.addEventListener(type, drop)
  pad.addEventListener('contextmenu', event => event.preventDefault())

  function lift(event: PointerEvent) {
    const hands = toucher()
    if (hands?.held.delete(event.pointerId)) sync(hands, event.timeStamp)
  }

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      const hands = toucher()
      if (!playing() || !hands) return
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      hands.held.set(event.pointerId, button.dataset.hold!)
      sync(hands, event.timeStamp)
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(type, lift)
    button.addEventListener('contextmenu', event => event.preventDefault())
  }

  // A gamepad only shows its state when asked, so between frames of play ask now and then.
  let watch = 0
  const attend = () => {
    clearInterval(watch)
    if (gamepads().length) watch = window.setInterval(() => { if (!playing()) watchMenus(handlers) }, 60)
  }
  window.addEventListener('gamepadconnected', attend)
  window.addEventListener('gamepaddisconnected', attend)
  attend()

  // Asks each gamepad what its person is doing, once a frame.
  function poll(now: number) {
    const found = gamepads()
    everyone.forEach((hands, person) => {
      const index = padOf(hands.device)
      const mine = hands.device === 'solo' ? found : found.filter(one => one.index === index)
      if (!mine.length && !hands.pads.length) return

      const before = hands.pads
      hands.pads = mine.map((one, i) => readPad(one, before[i]?.edge ?? false))
      if (hands.pads.some((state, i) => state.plan && !before[i]?.plan)) plan(person)
      if (hands.pads.some(state => state.shoot || state.pass || state.shove || state.x || state.z) && hands.touches) useTouch(false)
      sync(hands, now)
    })
    watchMenus(handlers)
  }

  // Shot timing is judged in hundredths of a second, so split each frame at the
  // moment a key or finger moved (ms) instead of rounding it to the frame.
  return (match: Match, from: number, now: number) => {
    poll(now)
    // Opening the menu from a gamepad stops play on the spot.
    if (!playing()) return
    const inputs = () => everyone.map(hands => hands.input)
    while (changes.length && changes[0]!.at <= now) {
      const { at, hands, input } = changes.shift()!
      const when = Math.max(from, at)
      match.advance((when - from) / 1000, ...inputs())
      from = when
      hands.input = input
      // Register the press even if it is released again before the next step.
      match.advance(0, ...inputs())
    }
    match.advance(Math.max(0, now - from) / 1000, ...inputs())
  }
}
