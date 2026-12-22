import type { Input, Race } from '../simulation/race.ts'

const bindings: Record<string, string> = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'nitro',
}

const held = new Map<string | number, string>()
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-hold]')
const changes: { at: number; input: Input }[] = []
let input: Input

function useTouch(enabled: boolean, at?: number) {
  document.body.classList.toggle('touch', enabled)
  sync(at)
}

function sync(at?: number) {
  const active = Array.from(held.values())

  // Overlapping directions turn the wheel toward the newest press. Lifting
  // that key or finger restores the previous one without a special maneuver.
  let steer = 0
  for (const action of active) {
    if (action === 'left') steer = -1
    if (action === 'right') steer = 1
  }

  // Auto-throttle moves the kart but must not count as a timed pedal tap.
  const next = {
    gas: active.includes('gas'),
    autoThrottle: document.body.classList.contains('touch'),
    brake: active.includes('brake'),
    steer,
    drift: active.includes('drift'),
    nitro: active.includes('nitro'),
  }

  if (at === undefined) input = next
  else changes.push({ at, input: next })
  for (const button of buttons) button.classList.toggle('held', active.includes(button.dataset.hold!))
}

export function release() {
  held.clear()
  changes.length = 0
  sync()
}

export function controls(racing: () => boolean) {
  useTouch(matchMedia('(pointer: coarse)').matches)

  window.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' && !document.body.classList.contains('touch')) {
      useTouch(true, racing() ? event.timeStamp : undefined)
    }
  })

  window.addEventListener('keydown', event => {
    const action = bindings[event.code]
    if (!racing() || !action || event.ctrlKey || event.metaKey || event.altKey) return

    event.preventDefault()
    if (event.repeat) return

    held.set(event.code, action)
    useTouch(false, event.timeStamp)
  })

  window.addEventListener('keyup', event => {
    if (held.delete(event.code)) sync(event.timeStamp)
  })

  function lift(event: PointerEvent) {
    if (held.delete(event.pointerId)) sync(event.timeStamp)
  }

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (!racing()) return

      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      held.set(event.pointerId, button.dataset.hold!)
      sync(event.timeStamp)
    })

    button.addEventListener('pointerup', lift)
    button.addEventListener('pointercancel', lift)
    button.addEventListener('lostpointercapture', lift)
    button.addEventListener('contextmenu', event => event.preventDefault())
  }

  // A tap can start and finish between renders. Split the frame at DOM
  // timestamps (ms), leaving fixed-step integration to the race (seconds).
  return (race: Race, from: number, now: number) => {
    while (changes.length && changes[0]!.at <= now) {
      const change = changes.shift()!
      const at = Math.max(from, change.at)
      race.advance((at - from) / 1000, input)
      from = at
      input = change.input
    }
    race.advance(Math.max(0, now - from) / 1000, input)
  }
}
