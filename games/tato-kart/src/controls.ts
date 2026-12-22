import type { Input } from './race.ts'

const bindings: Record<string, string> = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'nitro',
}

const keys = new Set<string>()
const touches = new Map<number, HTMLButtonElement>()
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-hold]')
const input: Input = { gas: false, brake: false, steer: 0, drift: false, nitro: false }

export function useTouch(enabled: boolean) {
  document.body.classList.toggle('touch', enabled)
  sync()
}

function sync() {
  const active = new Set(Array.from(keys, code => bindings[code]))
  for (const button of touches.values()) active.add(button.dataset.hold)

  // Auto throttle lets a touch driver steer and drift with just two thumbs.
  input.gas = document.body.classList.contains('touch') || active.has('gas')
  input.brake = active.has('brake')
  input.steer = Number(active.has('right')) - Number(active.has('left'))
  input.drift = active.has('drift')
  input.nitro = active.has('nitro')

  for (const button of buttons) button.classList.toggle('held', active.has(button.dataset.hold))
}

export function release() {
  keys.clear()
  touches.clear()
  sync()
}

export function controls(racing: () => boolean) {
  useTouch(matchMedia('(pointer: coarse)').matches)

  window.addEventListener('keydown', event => {
    if (!racing() || !bindings[event.code] || event.ctrlKey || event.metaKey || event.altKey) return

    event.preventDefault()
    if (event.repeat) return

    keys.add(event.code)
    useTouch(false)
  })

  window.addEventListener('keyup', event => {
    if (keys.delete(event.code)) sync()
  })

  function lift(event: PointerEvent) {
    if (touches.delete(event.pointerId)) sync()
  }

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (!racing()) return

      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      touches.set(event.pointerId, button)
      sync()
    })

    button.addEventListener('pointerup', lift)
    button.addEventListener('pointercancel', lift)
    button.addEventListener('lostpointercapture', lift)
    button.addEventListener('contextmenu', event => event.preventDefault())
  }

  return input
}
