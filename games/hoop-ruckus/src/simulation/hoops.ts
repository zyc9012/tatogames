import type { Side } from './court.ts'

// Each end has three backboards up a giant pool ladder, and every board has a
// lower and an upper slot. All of an end's hoops share one vertical axis, so a
// ball dropped in at the top falls through the lot.
export const boardCount = 3
export const slotCount = 2
export const slotHeight = (board: number, slot: number) => 2.5 + board * 1.05 + slot * 0.42

// A place to hang a hoop. The side is the one that scores there.
export interface Perch { side: Side; board: number; slot: number }

export class Hoop {
  readonly id: number
  perch: Perch | null

  constructor(id: number, perch: Perch | null) {
    this.id = id
    this.perch = perch
  }

  // Height of the rim while it hangs.
  get y() {
    return this.perch ? slotHeight(this.perch.board, this.perch.slot) : 0
  }
}

// Both ends start with one hoop on the lower slot of each board.
export function hangHoops() {
  return Array.from({ length: boardCount * 2 }, (_, id) =>
    new Hoop(id, { side: id < boardCount ? 0 : 1, board: id % boardCount, slot: 0 }))
}
