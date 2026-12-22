import { center, size, type Game } from '../gameplay/board.ts'
import type { Text } from './locale.ts'

export function coordinate(at: number) {
  return String.fromCharCode(65 + at % size) + (size - Math.floor(at / size))
}

function drawLines() {
  const lines = []
  for (let i = 0; i < size; i++) {
    const p = 100 * (i + 1)
    lines.push(`<path d="M100 ${p}H1500M${p} 100V1500"/>`)
    for (const edge of [40, 1560]) {
      lines.push(`<text x="${p}" y="${edge}">${String.fromCharCode(65 + i)}</text>`)
      lines.push(`<text x="${edge}" y="${p}">${size - i}</text>`)
    }
  }

  for (const [x, y] of [[4, 4], [12, 4], [8, 8], [4, 12], [12, 12]] as const) {
    lines.push(`<circle cx="${100 * x}" cy="${100 * y}" r="10"/>`)
  }
  document.getElementById('lines')!.innerHTML = lines.join('')
}

const grid = document.getElementById('grid')!
const preview = document.getElementById('preview')!

export class BoardView {
  private points: HTMLButtonElement[] = []
  private cursor = center
  private pointer: number | null = null
  private target: number | null = null

  constructor(place: (at: number) => void) {
    drawLines()
    for (let y = 0; y < size; y++) {
      const row = document.createElement('div')
      row.setAttribute('role', 'row')
      for (let x = 0; x < size; x++) {
        const at = y * size + x
        const point = document.createElement('button')
        point.setAttribute('role', 'gridcell')
        point.tabIndex = at === center ? 0 : -1
        point.addEventListener('focus', () => this.select(at))
        point.addEventListener('click', event => {
          // Physical pointers are handled on release, including slide-to-aim.
          if (event.detail === 0) place(at)
        })
        this.points.push(point)
        row.append(point)
      }
      grid.append(row)
    }

    grid.addEventListener('keydown', event => {
      const x = this.cursor % size
      const y = Math.floor(this.cursor / size)
      let at = this.cursor
      switch (event.code) {
        case 'ArrowLeft': if (x > 0) at--; break
        case 'ArrowRight': if (x < size - 1) at++; break
        case 'ArrowUp': if (y > 0) at -= size; break
        case 'ArrowDown': if (y < size - 1) at += size; break
        case 'Enter':
        case 'Space':
          event.preventDefault()
          if (!event.repeat) place(at)
          return
        default: return
      }
      event.preventDefault()
      this.points[at]!.focus({ preventScroll: true })
    })

    grid.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || this.pointer !== null || !grid.dataset.turn) return
      event.preventDefault()
      this.pointer = event.pointerId
      grid.setPointerCapture(event.pointerId)
      this.aim(event)
    })
    grid.addEventListener('pointermove', event => {
      if (event.pointerId === this.pointer) this.aim(event)
    })
    grid.addEventListener('pointerup', event => {
      if (event.pointerId !== this.pointer) return
      this.aim(event)
      const at = this.target
      this.cancel()
      if (at !== null) {
        this.points[at]!.focus({ preventScroll: true })
        place(at)
      }
    })
    for (const type of ['pointercancel', 'lostpointercapture'] as const) {
      grid.addEventListener(type, event => {
        if (event.pointerId === this.pointer) this.cancel()
      })
    }
    window.addEventListener('blur', () => this.cancel())
    window.addEventListener('resize', () => this.cancel())
  }

  private select(at: number) {
    this.points[this.cursor]!.tabIndex = -1
    this.cursor = at
    this.points[at]!.tabIndex = 0
  }

  private aim(event: PointerEvent) {
    const rect = grid.getBoundingClientRect()
    const x = Math.floor((event.clientX - rect.left) * size / rect.width)
    const y = Math.floor((event.clientY - rect.top) * size / rect.height)
    const at = x >= 0 && x < size && y >= 0 && y < size ? y * size + x : null
    if (at === this.target) return

    if (this.target !== null) this.points[this.target]!.classList.remove('aim')
    this.target = at
    preview.hidden = at === null || event.pointerType === 'mouse'
    if (at === null) return

    this.points[at]!.classList.add('aim')
    if (!preview.hidden) {
      preview.textContent = coordinate(at)
      preview.style.left = `${(x + 1) * 100 / (size + 1)}%`
      preview.style.top = `${(y + 1) * 100 / (size + 1)}%`
    }
  }

  cancel() {
    if (this.pointer !== null && grid.hasPointerCapture(this.pointer)) grid.releasePointerCapture(this.pointer)
    if (this.target !== null) this.points[this.target]!.classList.remove('aim')
    this.pointer = this.target = null
    preview.hidden = true
  }

  render(game: Game, t: Text, interactive: boolean, numbers: boolean, placed: boolean) {
    this.cancel()
    if (interactive) grid.dataset.turn = String(game.turn)
    else delete grid.dataset.turn
    grid.setAttribute('aria-disabled', String(!interactive))
    if (!game.moves.length && !grid.contains(document.activeElement)) this.select(center)

    const latest = game.moves.at(-1)
    const order = new Map(game.moves.map((at, i) => [at, i + 1]))
    this.points.forEach((point, at) => {
      const stone = game.board[at]
      const won = !!game.result?.line.includes(at)
      const label = [coordinate(at), stone === 1 ? t.black : stone === 2 ? t.white : t.empty]
      if (stone) label.push(String(order.get(at)))
      if (at === latest) label.push(t.latest)
      if (won) label.push(t.winning)

      point.setAttribute('aria-label', label.join(' · '))
      point.setAttribute('aria-disabled', String(!interactive || !!stone))
      if (stone) point.dataset.stone = String(stone)
      else delete point.dataset.stone
      point.textContent = numbers && stone ? String(order.get(at)) : ''
      point.classList.toggle('last', at === latest)
      point.classList.toggle('winning', won)
      point.classList.toggle('placed', placed && at === latest)
    })
  }
}
