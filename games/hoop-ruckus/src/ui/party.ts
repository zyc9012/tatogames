import type { Device } from './devices.ts'

// What each of the four plays with, or null for the computer: the person at the menu
// first, then their teammate and the two rivals. The first seat never goes empty.
export type Seats = readonly [Device, Device | null, Device | null, Device | null]
export const alone: Seats = ['solo', null, null, null]

// Gives a device to a seat. Whoever had it takes over what that seat had, or else
// anything still free. `around` lists what is there to play with. If somebody would be
// left with nothing, nobody moves.
export function sit(seats: Seats, seat: number, device: Device | null, around: readonly Device[]): Seats {
  if (seat === 0 && !device) return seats
  const next: (Device | null)[] = seats.map((held, i) => i === seat ? device : held === device && device ? seats[seat]! : held)
  if (!next.slice(1).some(Boolean)) return seat === 0 && device ? [device, null, null, null] : alone

  if (!next[0] || next[0] === 'solo') next[0] = around.find(free => !next.includes(free)) ?? null
  return next[0] ? next as unknown as Seats : seats
}

// Two people right away, on the same side or against each other. The second gets a
// gamepad if there is one, which leaves more room at the keyboard.
export function pairUp(against: boolean, around: readonly Device[]): Seats {
  const second = around.find(device => device.startsWith('pad')) ?? 'right'
  return against ? ['left', null, second, null] : ['left', second, null, null]
}

// The people who will play, with the index of each one's player in the match. A lone
// person may use everything, and in the cup the rivals always belong to the computer.
export function people(seats: Seats, pick: 0 | 1, cup: boolean) {
  const indexes = [pick, pick ? 0 : 1, 2, 3]
  const found = seats.flatMap((device, seat) => device && !(cup && seat > 1) ? [{ device, index: indexes[seat]! }] : [])
  return found.length > 1 ? found : [{ device: 'solo' as Device, index: pick }]
}
