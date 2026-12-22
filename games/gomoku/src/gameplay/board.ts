export const size = 15
export const area = size * size
export const center = (area - 1) / 2
export type Rule = 'freestyle' | 'exact'
export type Stone = 1 | 2
export type Cell = Stone | 0
export type Board = readonly Cell[]

export interface Move {
  ply: number
  stone: Stone
  at: number
}

export interface Result {
  winner: Cell
  line: number[]
}

export class IllegalMove extends Error {}

export function other(stone: Stone): Stone {
  return stone === 1 ? 2 : 1
}

// Number intersections in row-major order. Never step across a row boundary.
function index(x: number, y: number) {
  return x >= 0 && x < size && y >= 0 && y < size ? y * size + x : -1
}

interface Five {
  points: number[]
  before: number
  after: number
}

function enumerate() {
  const lines: Five[] = []
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
    for (let start = 0; start < area; start++) {
      const x = start % size
      const y = Math.floor(start / size)
      const point = (i: number) => index(x + i * dx, y + i * dy)
      if (point(4) < 0) continue

      lines.push({ points: [start, point(1), point(2), point(3), point(4)], before: point(-1), after: point(5) })
    }
  }
  return lines
}

export const fives = enumerate()
const through = Array.from({ length: area }, (_, at) => fives.filter(line => line.points.includes(at)))

// In exact-five a longer run is legal, but none of its five-cell windows wins.
export function eligible(board: Board, line: Five, stone: Stone, rule: Rule) {
  return rule === 'freestyle' || (board[line.before] !== stone && board[line.after] !== stone)
}

function winningLine(board: Board, at: number, stone: Stone, rule: Rule) {
  const won = new Set<number>()
  for (const line of through[at]!) {
    if (eligible(board, line, stone, rule) && line.points.every(point => board[point] === stone)) {
      for (const point of line.points) won.add(point)
    }
  }
  return [...won]
}

export class Game {
  readonly rule: Rule
  private cells: Cell[] = Array<Cell>(area).fill(0)
  private history: number[] = []
  result: Result | null = null

  constructor(rule: Rule, moves: readonly number[] = []) {
    this.rule = rule
    for (const at of moves) this.play({ at, stone: this.turn, ply: this.history.length })
  }

  get board(): Board {
    return this.cells
  }

  get moves(): readonly number[] {
    return this.history
  }

  get turn(): Stone {
    return this.history.length % 2 === 0 ? 1 : 2
  }

  // A replay, a person and a computer must all advance the same turn exactly once.
  play({ at, stone, ply }: Move) {
    if (this.result) throw new IllegalMove('The game has finished')
    if (ply !== this.history.length || stone !== this.turn) throw new IllegalMove('Out of turn')
    if (!Number.isInteger(at) || at < 0 || at >= area) throw new IllegalMove('Outside the board')
    if (this.cells[at]) throw new IllegalMove('Occupied intersection')

    this.cells[at] = stone
    this.history.push(at)
    const line = winningLine(this.cells, at, stone, this.rule)
    if (line.length) this.result = { winner: stone, line }
    else if (this.history.length === area) this.result = { winner: 0, line }
  }
}
