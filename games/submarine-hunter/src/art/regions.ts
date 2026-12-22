import type { Sea } from '../gameplay/rules.ts'
import type { Pixels } from './pixels.ts'

type Random = (lo: number, hi: number) => number

export const waterColors = {
  bay: ['#12dbdf', '#02aace', '#0478b6', '#064687', '#071b4e'],
  port: ['#ffbd7b', '#bb6388', '#684c88', '#342e68', '#161337'],
  ice: ['#beffff', '#3ccbd7', '#228baa', '#134d82', '#0c2554'],
  trench: ['#18adae', '#085780', '#11295c', '#121443', '#050d24'],
  storm: ['#63b5bf', '#326e8a', '#204e70', '#152e54', '#0b1635'],
  lava: ['#fc865c', '#a64658', '#672f50', '#351e40', '#180f2c'],
} as const

const skies = {
  port: ['#432579', '#eb5564', '#ffce73'],
  ice: ['#3a81bf', '#8ddfff', '#faffff'],
  trench: ['#110f3d', '#372e77', '#2abec0'],
  storm: ['#15243e', '#425b79', '#9bb7bf'],
  lava: ['#381638', '#ba352b', '#ffb43f'],
} as const

function docks(p: Pixels, r: Random, w: number, h: number) {
  p.glow('#ffe794', w * 0.74, h - 17, 70)

  for (let y = -24; y <= 24; y++) {
    if (y > 0 && y % 5 === 0) continue
    const span = Math.round(Math.sqrt(24 ** 2 - y ** 2))
    p.box(y < 0 ? '#fff9c0' : '#ffde70', w * 0.74 - span, h - 17 + y, span * 2)
  }

  for (let i = 0; i < 42; i++) p.box('#ffaf8c88', r(0, w), r(2, h - 20), r(8, 90), r(1, 2))

  for (let x = 0; x < w; x += r(7, 15)) {
    const size = r(4, 14) + (x < 235 || x > w - 145 ? r(4, 24) : 0)
    p.box('#834368', x, h - size, 17, size)
    p.box('#834368', x + 3, h - size - 3, 6, 3)
    for (let y = 4; y < size; y += 5) p.box('#ffc677', x + r(1, 6), h - y, 3, 2)
  }

  for (const [x, side] of [[80, 1], [184, 1], [w - 68, -1]] as const) {
    const y = h - (x === 184 ? 34 : 45)
    const crane = '#352556'

    p.box(crane, x - 4, y, 9, h - y)
    p.box(crane, x - 1, y - 16, 3, 16)

    p.box(crane, x - (side === 1 ? 19 : 62), y, 82, 4)
    p.line(crane, x, y - 16, x + side * 54, y)
    p.line(crane, x, y - 16, x - side * 16, y)
    p.line(crane, x, y + 14, x + side * 14, h, 3)
    p.line(crane, x, y + 14, x - side * 14, h, 3)

    p.box(crane, x + side * 45, y + 3, 2, 14)
    p.box(crane, x + side * 45 - 2, y + 15, 6, 4)
    p.box('#ff6645', x - 1, y - 18, 3, 2)

    for (let i = -3; i < 3; i++) {
      const size = r(1, 3) * 6
      p.box(crane, x + i * 15, h - size, 14, size)
      p.box('#c96261', x + i * 15, h - size, 14)
    }
  }
}

function mountains(p: Pixels, r: Random, w: number, h: number, sea: 'ice' | 'lava' | 'trench') {
  const ice = sea === 'ice'
  const dark = ice ? '#4287ba' : sea === 'lava' ? '#411832' : '#0c2554'
  const light = ice ? '#cefaff' : sea === 'lava' ? '#78293b' : '#225281'

  for (let x = 0; x < w + 100; x += r(42, 89)) {
    const size = r(16, 37) + (x < 220 || x > w - 164 ? r(15, 39) : 0)

    for (let y = 0; y < size; y += 2) {
      const width = Math.round(y * (sea === 'trench' ? 0.45 : 1.2)) + r(1, 4)
      const ridge = Math.floor(Math.sin(y / 6) * y / 4)

      p.box(dark, x - width, h - size + y, width * 2, 2)
      p.box(light, x + ridge, h - size + y, width - ridge, 2)

      if (ice && y < size * 0.42) {
        p.box('#f9ffff', x - width, h - size + y, width + ridge, 2)
        p.box('#95d9f5', x + ridge, h - size + y, width - ridge, 2)
      }
    }
  }

  if (ice) {
    for (let x = 0; x < w; x += r(7, 25)) {
      const top = h - r(3, 18)
      p.box('#73c6e4', x, top, 21, h - top)
      p.box('#ecffff', x, top, 21, 3)
      p.box('#c2efff', x, top, 3, h - top)
    }
  }
}

function volcano(p: Pixels, r: Random, x: number, h: number) {
  const y = h - 48

  for (let i = 0; i < 48; i++) {
    const span = Math.round(11 + i * 0.8 + i * i * 0.025) + r(-1, 1)
    p.box('#251832', x - span, y + i, 2 * span)
    p.box('#561e35', x - span, y + i, span * 0.55)

    for (const offset of [-1, 0.4, 0.9]) {
      const dx = Math.sin(i / 3 + offset * 2) * 4 + span * offset * 0.67
      p.box('#f34320', x + dx, y + i, 5)
      p.box('#ffb62b', x + dx + 1, y + i, 2)
    }
  }

  for (let i = 0; i < 14; i++) p.oval('#55223a', x + i * 3, y - 7 - i * 2, 5 + i, 5 + i)
  p.glow('#ff7624', x, y, 35)
  p.box('#ffde59', x - 10, y, 21, 3)
  for (let i = 0; i < 24; i++) p.box('#ffc139', x + r(-20, 20), y - r(1, 23), 2, 2)
}

export function regionalSky(p: Pixels, r: Random, w: number, h: number, sea: Exclude<Sea, 'bay'>) {
  const colors = skies[sea]
  const gradient = p.ctx.createLinearGradient(0, 0, 0, h)

  colors.forEach((color, i) => gradient.addColorStop(i / 2, color))
  p.ctx.fillStyle = gradient
  p.ctx.fillRect(0, 0, w, h)

  if (sea === 'port') return docks(p, r, w, h)

  if (sea === 'storm') {
    for (let i = 0; i < 58; i++) {
      const y = r(0, h - 35)
      const x = r(0, w)
      p.oval('#8fa8c0', x, y + 2, 52, 13)
      p.oval(y < h / 2 ? '#223453' : '#4b617d', x, y, 60, 14)
    }

    for (let x = 0; x < w; x += 3) {
      const rise = Math.round((1 + Math.cos(x / 57)) * 6 + r(0, 3))
      p.box('#233954', x, h - rise, 3, rise)
    }

    return
  }

  if (sea === 'trench') {
    for (let i = 0; i < 155; i++) p.box('#bbfffc', r(0, w), r(0, h), r(1, 2))

    for (let x = 0; x < w; x += 2) {
      const y = h - 45 + Math.sin(x / 52) * 11 + Math.cos(x / 23) * 6
      p.box('#26fbde30', x, y - r(14, 34), 2, 31)
      p.box('#65f9db50', x, y - 8, 2, 7)
    }

    p.glow('#79ffea', w * 0.72, h - 43, 36)
    p.oval('#d4ffef', w * 0.72, h - 43, 14)
    p.oval('#314c82', w * 0.72 - 5, h - 47, 12)
  }

  mountains(p, r, w, h, sea)

  if (sea === 'lava') {
    volcano(p, r, 128, h)
    volcano(p, r, w - 99, h)
  }
}

export function regionalFloor(p: Pixels, r: Random, w: number, h: number, sea: Sea) {
  if (sea === 'bay') return

  const lava = sea === 'lava'
  const trench = sea === 'trench'

  for (let x = 0; x < w; x += r(3, 8)) {
    const rise = Math.round(5 + Math.abs(Math.sin(x / 37)) * 12 + r(-3, 4))
    p.box(sea === 'ice' ? '#0a3054' : '#090f28', x, h - rise, 9, rise)

    if ((trench || lava) && r(0, 3) === 0) {
      const color = lava ? '#ff5b26' : r(0, 1) ? '#4cf7ed' : '#c06aff'
      const y = h - rise - r(4, 16)

      p.box(lava ? '#321733' : '#143a65', x - 2, y, 6, h - y)
      p.glow(color, x, y, 16)
      p.oval(lava ? '#ffcd37' : '#d6ffff', x, y, 4, 1)
    }
  }
}
