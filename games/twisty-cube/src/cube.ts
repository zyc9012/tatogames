export const sizes = [2, 3, 4] as const
export type Size = typeof sizes[number]

export const faces = ['U', 'D', 'L', 'R', 'F', 'B'] as const
export type Face = typeof faces[number]

export const axes = ['x', 'y', 'z'] as const
export type Axis = typeof axes[number]
type Point = Record<Axis, number>
type Direction = 1 | -1

export interface Move {
  axis: Axis
  layer: number
  direction: Direction
}

interface Piece {
  position: Point
  stickers: { color: Face; normal: Point }[]
}

// Coordinates increase to the right, up and towards the front face.
const sides = {
  U: ['y', 1], D: ['y', -1], L: ['x', -1], R: ['x', 1], F: ['z', 1], B: ['z', -1],
} as const

export function faceMove(size: Size, face: Face, reverse = false, inner = false): Move {
  const [axis, side] = sides[face]
  const depth = inner && size > 2 ? 1 : 0

  // Clockwise is defined looking at the selected face from outside the cube.
  return {
    axis,
    layer: side > 0 ? size - 1 - depth : depth,
    direction: reverse ? side : side === 1 ? -1 : 1,
  }
}

export function inverse(move: Move): Move {
  return { ...move, direction: move.direction === 1 ? -1 : 1 }
}

const planes = { x: ['y', 'z'], y: ['z', 'x'], z: ['x', 'y'] } as const

// Quarter turns are integer swaps and reflections. Only the display interpolates angles.
function rotate(point: Point, move: Move, max: number) {
  const [a, b] = planes[move.axis]
  const old = point[a]
  point[a] = move.direction === 1 ? max - point[b] : point[b]
  point[b] = move.direction === 1 ? old : max - old
}

export class Cube {
  readonly size: Size
  readonly pieces: Piece[] = []

  constructor(size: Size, moves: Move[] = []) {
    this.size = size

    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        for (let z = 0; z < size; z++) {
          const position = { x, y, z }
          const stickers: Piece['stickers'] = []

          for (const color of faces) {
            const [axis, sign] = sides[color]
            if (position[axis] !== (sign === 1 ? size - 1 : 0)) continue

            const normal = { x: 0, y: 0, z: 0 }
            normal[axis] = sign
            stickers.push({ color, normal })
          }

          if (stickers.length) this.pieces.push({ position, stickers })
        }
      }
    }

    for (const move of moves) this.turn(move)
  }

  turn(move: Move) {
    for (const piece of this.pieces) {
      if (piece.position[move.axis] !== move.layer) continue
      rotate(piece.position, move, this.size - 1)
      for (const sticker of piece.stickers) rotate(sticker.normal, move, 0)
    }
  }

  get solved() {
    // Moving every layer can change the cube's orientation without mixing any colors.
    const colors = new Map<string, Face>()

    for (const piece of this.pieces) {
      for (const { normal, color } of piece.stickers) {
        const side = `${normal.x},${normal.y},${normal.z}`
        if (colors.has(side) && colors.get(side) !== color) return false
        colors.set(side, color)
      }
    }

    return true
  }
}

export function scramble(size: Size) {
  const moves: Move[] = []
  const count = { 2: 12, 3: 24, 4: 40 }[size]

  for (let i = 0; i < count; i++) {
    const choices = faces.filter(face => sides[face][0] !== moves.at(-1)?.axis)
    const face = choices[Math.floor(Math.random() * choices.length)]!
    moves.push(faceMove(size, face, Math.random() < 0.5, size === 4 && Math.random() < 0.5))
  }

  if (new Cube(size, moves).solved) moves.push(faceMove(size, 'U'))

  return moves
}
