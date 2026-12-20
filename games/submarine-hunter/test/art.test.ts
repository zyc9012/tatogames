import assert from 'node:assert/strict'
import { test } from 'node:test'

import { type Pixels, rowCenters, snapSprite } from '../src/art/pixels.ts'
import { drawCharge, drawMine, drawSubmarineHull } from '../src/art/sprites.ts'

function raster(width: number, height: number, paint: (p: Pick<Pixels, 'box'>) => void) {
  const rows = Array.from({ length: height }, () => Array<string>(width).fill(''))

  paint({
    box(color, x, y, w = 1, h = 1) {
      for (let i = y; i < y + h; i++) rows[i]!.fill(color, x, x + w)
    },
  })

  return rows
}

test('fractional zoom keeps each window row centered on an evenly spaced pixel grid', () => {
  for (const scale of [0.69, 0.76, 1.54, 2.48]) {
    for (const [center, count, pitch] of [[48, 8, 8], [65, 7, 7], [62, 4, 11]] as const) {
      const row = rowCenters(center, count, pitch, scale)
      const steps = row.slice(1).map((x, i) => x - row[i]!)

      assert.ok(row.every(Number.isInteger))
      assert.equal(new Set(steps).size, 1)
      assert.ok(Math.abs(steps[0]! - pitch * scale) <= 0.5)

      const midpoint = (row[0]! + row[count - 1]!) / 2
      assert.ok(Math.abs(midpoint - center * scale) <= 0.5)
    }
  }
})

test('submarine paint leaves an even rim around both elliptical ends at fractional zoom', () => {
  for (const scale of [0.508, 0.69, 0.86, 1, 1.43, 1.54, 2.584, 3.04, 3.875]) {
    const pixels = raster(Math.round(100 * scale), Math.round(38 * scale), p => {
      drawSubmarineHull(p, scale, { rect: (x, y, w, h) => p.box('paint', x, y, w, h) })
    })

    const rows = pixels.filter(row => row.some(Boolean))
    const edge = rows.map(row => row.findIndex(Boolean))
    const left = Math.min(...edge)
    const stroke = rows.findIndex(row => row.includes('paint'))

    assert.equal(stroke, Math.round(2 * scale))
    assert.deepEqual(rows, [...rows].reverse())

    for (const [y, row] of rows.entries()) {
      const hull = row.slice(left)

      assert.deepEqual(hull, [...hull].reverse())

      const x = row.indexOf('paint')
      if (x < 0) continue

      // On a slope the nearest point on the rim may be several scanlines away.
      const distance = Math.min(...edge.map((outer, i) => Math.hypot(x - outer, y - i)))

      assert.ok(Math.abs(distance - stroke) < 1, `scale ${scale}, row ${y}: ${distance}px`)
    }
  }
})

test('a health bar follows the same screen pixels as its hull through a turn and camera shake', () => {
  const bar = { x: 0, y: 0 }

  for (const zoom of [0.625, 4 / 3, 2.5]) {
    for (const [x, shift] of [[302.45, 0], [303.22, 0.4], [303.99, -0.6], [303.22, 0]] as const) {
      const hull = { x, y: 190.3 + shift, displayOriginX: 66.5, displayOriginY: 33.25 }
      snapSprite(hull, zoom, { e: shift, f: -shift }, bar)

      const left = bar.x * zoom + shift
      const top = bar.y * zoom - shift

      assert.ok(Math.abs(left - Math.round(left)) < 1e-9)
      assert.ok(Math.abs(top - Math.round(top)) < 1e-9)
      assert.ok(Math.abs((hull.x - bar.x) * zoom - hull.displayOriginX) < 1e-9)
      assert.ok(Math.abs((hull.y - bar.y) * zoom - hull.displayOriginY) < 1e-9)
    }
  }
})

test('depth charges have mirrored fins, highlights and a uniform outline at different sizes', () => {
  for (const [width, height] of [[8, 12], [14, 20], [18, 26], [22, 30], [34, 48]] as const) {
    const rows = raster(width, height, p => drawCharge(p, width, height))
    const outline = rows[0]![0]
    const thickness = rows.findIndex(row => row.some(color => color && color !== outline))

    assert.ok(outline && thickness > 0)

    for (const row of rows) {
      assert.deepEqual(row, [...row].reverse())
      const inset = row.filter(Boolean).findIndex(color => color !== outline)
      if (inset >= 0) assert.equal(inset, thickness)
    }
  }
})

test('all eight mine tips remain full, equally sized squares on odd and even grids', () => {
  for (const [size, tip] of [[13, 1], [20, 2], [24, 2], [33, 3], [46, 4], [61, 5]] as const) {
    const rows = raster(size, size, p => drawMine(p, size, tip))
    const mask = rows.map(row => row.map(color => color === '#fd845f'))

    assert.deepEqual(mask, [...mask].reverse())

    for (const [i, row] of mask.entries()) assert.deepEqual(row, mask.map(line => line[i]))

    const spans = mask.flatMap(row => row.map(Number).join('').match(/1+/g) ?? [])

    assert.equal(spans.length, 8 * tip)
    assert.ok(spans.every(span => span.length === tip))
  }
})
