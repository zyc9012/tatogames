import type { Match } from '../simulation/match.ts'
import type { Input } from '../simulation/player.ts'
import { DoubleTap } from './double-tap.ts'

const bindings: Record<string, string> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyJ: 'pass', KeyZ: 'pass', KeyK: 'shoot', KeyX: 'shoot', Space: 'shoot', KeyL: 'shove', KeyC: 'shove',
}

const held = new Map<string | number, string>()
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-hold]')
const pad = document.querySelector<HTMLElement>('#stick')!
const base = pad.querySelector<HTMLElement>('.base')!
const knob = base.querySelector('i')!

const changes: { at: number; input: Input }[] = []
const taps = new DoubleTap()
let stick = { x: 0, z: 0, run: false }
let input: Input

const isDirection = (action: string) => action === 'left' || action === 'right' || action === 'up' || action === 'down'

function sync(at?: number) {
  const active = Array.from(held.values())

  // With opposite keys down, the newest one wins. Letting go restores the other.
  let x = 0
  let z = 0
  for (const action of active) {
    if (action === 'left') x = -1
    if (action === 'right') x = 1
    if (action === 'up') z = -1
    if (action === 'down') z = 1
  }

  if (!active.some(isDirection)) taps.stop()

  const next = {
    x: x || stick.x, z: z || stick.z, run: taps.running || stick.run,
    shoot: active.includes('shoot'), pass: active.includes('pass'), shove: active.includes('shove'),
  }
  if (at === undefined) input = next
  else changes.push({ at, input: next })
  for (const button of buttons) button.classList.toggle('held', active.includes(button.dataset.hold!))
}

function useTouch(enabled: boolean) {
  document.body.classList.toggle('touch', enabled)
}

function rest() {
  stick = { x: 0, z: 0, run: false }
  base.style.translate = ''
  knob.style.translate = ''
  base.classList.remove('active', 'running')
}

export function release() {
  held.clear()
  changes.length = 0
  rest()
  sync()
}

export function controls(playing: () => boolean) {
  useTouch(matchMedia('(pointer: coarse)').matches)

  window.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') useTouch(true)
  })

  window.addEventListener('keydown', event => {
    const action = bindings[event.code]
    if (!playing() || !action || event.ctrlKey || event.metaKey || event.altKey) return

    event.preventDefault()
    if (event.repeat) return
    held.set(event.code, action)
    if (isDirection(action)) taps.press(action, event.timeStamp)
    useTouch(false)
    sync(event.timeStamp)
  })

  window.addEventListener('keyup', event => {
    if (held.delete(event.code)) sync(event.timeStamp)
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
    if (event.pointerId !== thumb || !playing()) return
    const reach = base.offsetWidth * 0.42
    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    const distance = Math.hypot(dx, dy)
    const share = distance > reach ? reach / distance : 1
    knob.style.translate = `${dx * share}px ${dy * share}px`

    // Ignore the first few pixels and reach a full walk early. Pushing to the edge
    // runs, and easing off a little does not end the run by accident.
    const push = Math.min(1, Math.max(0, distance / reach - 0.18) / 0.35)
    const run = distance / reach > (stick.run ? 0.78 : 0.96)
    stick = distance ? { x: dx / distance * push, z: dy / distance * push, run } : { x: 0, z: 0, run: false }
    base.classList.toggle('running', run)
    sync(event.timeStamp)
  })

  function drop(event: PointerEvent) {
    if (event.pointerId !== thumb) return
    thumb = null
    rest()
    sync(event.timeStamp)
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pad.addEventListener(type, drop)
  pad.addEventListener('contextmenu', event => event.preventDefault())

  function lift(event: PointerEvent) {
    if (held.delete(event.pointerId)) sync(event.timeStamp)
  }

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (!playing()) return
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      held.set(event.pointerId, button.dataset.hold!)
      sync(event.timeStamp)
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(type, lift)
    button.addEventListener('contextmenu', event => event.preventDefault())
  }

  // Shot timing is judged in hundredths of a second, so split each frame at the
  // moment a key or finger moved (ms) instead of rounding it to the frame.
  return (match: Match, from: number, now: number) => {
    while (changes.length && changes[0]!.at <= now) {
      const change = changes.shift()!
      const at = Math.max(from, change.at)
      match.advance((at - from) / 1000, input)
      from = at
      input = change.input
      // Register the press even if it is released again before the next step.
      match.advance(0, input)
    }
    match.advance(Math.max(0, now - from) / 1000, input)
  }
}
