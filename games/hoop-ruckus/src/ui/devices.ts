import type { Input } from '../simulation/player.ts'

// What somebody plays with. `solo` is everything at once, for a single person.
export const devices = ['solo', 'left', 'right', 'touch', 'pad0', 'pad1', 'pad2', 'pad3'] as const
export type Device = typeof devices[number]
export type Action = 'up' | 'down' | 'left' | 'right' | 'pass' | 'shoot' | 'shove' | 'plan'

const wasd: Record<string, Action> = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' }
const arrows: Record<string, Action> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }

const layouts: Partial<Record<Device, Record<string, Action>>> = {
  solo: {
    ...wasd, ...arrows, KeyJ: 'pass', KeyZ: 'pass', KeyK: 'shoot', KeyX: 'shoot', Space: 'shoot', KeyL: 'shove', KeyC: 'shove', KeyQ: 'plan', KeyU: 'plan',
  },
  // Two people share a keyboard, one at each end of it.
  left: { ...wasd, KeyF: 'pass', KeyG: 'shoot', KeyH: 'shove', KeyQ: 'plan' },
  right: {
    ...arrows, Comma: 'pass', Period: 'shoot', Slash: 'shove', KeyM: 'plan', Numpad1: 'pass', Numpad2: 'shoot', Numpad3: 'shove', Numpad0: 'plan',
  },
}

export const actionOf = (device: Device, code: string) => layouts[device]?.[code] ?? null

// What to print beside pass, shoot and fight. A gamepad's buttons are drawn by where
// they are, because makers do not agree on their names.
export const keycaps: Partial<Record<Device, readonly [string, string, string]>> = { solo: ['J', 'K', 'L'], left: ['F', 'G', 'H'], right: [',', '.', '/'] }
export const padCaps = ['left', 'bottom', 'right'] as const

export const padOf = (device: Device) => device.startsWith('pad') ? Number(device.slice(3)) : null

// Standard gamepad buttons, by where they sit.
const face = { shoot: 0, shove: 1, pass: 2, plan: 3 } as const
const cross = { up: 12, down: 13, left: 14, right: 15 } as const
const menu = 9
// How far a stick has to lean before it counts, to run, and to keep on running.
const slack = 0.24
const sprint = 0.93
const ease = 0.8

export interface PadState extends Input { plan: boolean; menu: boolean; ways: Action[] }

// Reads a gamepad. The cross walks like the arrow keys, so `ways` is there for telling
// a double tap, and pushing the stick all the way runs.
export function readPad({ axes, buttons }: Pick<Gamepad, 'axes' | 'buttons'>, running: boolean): PadState {
  const down = (index: number) => buttons[index]?.pressed ?? false
  const ways = (['up', 'down', 'left', 'right'] as const).filter(way => down(cross[way]))
  const lean = Math.min(1, Math.hypot(axes[0] ?? 0, axes[1] ?? 0))
  const push = lean > slack ? Math.min(1, (lean - slack) / 0.4) / lean : 0

  let x = (axes[0] ?? 0) * push
  let z = (axes[1] ?? 0) * push
  if (ways.length) {
    x = Number(ways.includes('right')) - Number(ways.includes('left'))
    z = Number(ways.includes('down')) - Number(ways.includes('up'))
  }
  return {
    x, z, run: !ways.length && lean > (running ? ease : sprint),
    shoot: down(face.shoot), pass: down(face.pass), shove: down(face.shove), plan: down(face.plan), menu: down(menu), ways,
  }
}
