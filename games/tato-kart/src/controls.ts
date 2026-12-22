import type { Input, Race } from './race.ts'

const bindings: Record<string, string> = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'nitro',
}

const keys = new Set<string>()
const touches = new Map<number, HTMLButtonElement>()
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-hold]')
const changes: { at: number; input: Input }[] = []
let input: Input

function useTouch(enabled: boolean, at?: number) {
  document.body.classList.toggle('touch', enabled)
  sync(at)
}

function sync(at?: number) {
  const active = new Set(Array.from(keys, code => bindings[code]))
  for (const button of touches.values()) active.add(button.dataset.hold)

  const left = active.has('left')
  const right = active.has('right')
  // Auto-throttle moves the kart but must not count as a timed pedal tap.
  const next = {
    gas: active.has('gas'),
    autoThrottle: document.body.classList.contains('touch'),
    brake: active.has('brake'),
    steer: Number(right) - Number(left),
    both: left && right,
    drift: active.has('drift'),
    nitro: active.has('nitro'),
  }

  if (at === undefined) input = next
  else changes.push({ at, input: next })
  for (const button of buttons) button.classList.toggle('held', active.has(button.dataset.hold))
}

export function release() {
  keys.clear()
  touches.clear()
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
    if (!racing() || !bindings[event.code] || event.ctrlKey || event.metaKey || event.altKey) return

    event.preventDefault()
    if (event.repeat) return

    keys.add(event.code)
    useTouch(false, event.timeStamp)
  })

  window.addEventListener('keyup', event => {
    if (keys.delete(event.code)) sync(event.timeStamp)
  })

  function lift(event: PointerEvent) {
    if (touches.delete(event.pointerId)) sync(event.timeStamp)
  }

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (!racing()) return

      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      touches.set(event.pointerId, button)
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
