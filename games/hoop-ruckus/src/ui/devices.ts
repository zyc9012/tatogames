import type { Input } from '../simulation/player.ts'
import type { Board } from './keys.ts'

// What somebody plays with. `solo` is everything at once, for a single person.
export const devices = ['solo', 'left', 'right', 'touch', 'pad0', 'pad1', 'pad2', 'pad3'] as const
export type Device = typeof devices[number]

// The part of the keyboard somebody plays with, if any.
export const boardOf = (device: Device): Board | null => device === 'solo' || device === 'left' || device === 'right' ? device : null

// A gamepad's buttons for pass, shoot and fight are drawn by where they are, because
// makers do not agree on their names.
export const padCaps = ['left', 'bottom', 'right'] as const

export const padOf = (device: Device) => device.startsWith('pad') ? Number(device.slice(3)) : null

// Standard gamepad buttons, by where they sit.
const face = { shoot: 0, shove: 1, pass: 2, plan: 3 } as const
const cross = { up: 12, down: 13, left: 14, right: 15 } as const
const shoulders = [4, 5, 6, 7]
const menu = 9
// How far a stick has to lean before it counts, to run, and to keep on running.
const slack = 0.24
const sprint = 0.93
const ease = 0.8

// `edge` is whether the stick is pushed far enough to run.
export interface PadState extends Input { plan: boolean; menu: boolean; edge: boolean }

// Reads a gamepad. Pushing the stick all the way runs, and so does holding any of the
// shoulder buttons, which is the only way to run with the cross. Takes the last `edge`.
export function readPad({ axes, buttons }: Pick<Gamepad, 'axes' | 'buttons'>, edge: boolean): PadState {
  const down = (index: number) => buttons[index]?.pressed ?? false
  const lean = Math.min(1, Math.hypot(axes[0] ?? 0, axes[1] ?? 0))
  const push = lean > slack ? Math.min(1, (lean - slack) / 0.4) / lean : 0

  let x = (axes[0] ?? 0) * push
  let z = (axes[1] ?? 0) * push
  if (Object.values(cross).some(down)) {
    x = Number(down(cross.right)) - Number(down(cross.left))
    z = Number(down(cross.down)) - Number(down(cross.up))
  }
  const far = lean > (edge ? ease : sprint)
  return {
    x, z, edge: far, run: far || shoulders.some(down),
    shoot: down(face.shoot), pass: down(face.pass), shove: down(face.shove), plan: down(face.plan), menu: down(menu),
  }
}
