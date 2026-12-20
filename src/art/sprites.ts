import type { Scene } from 'phaser'

import { type Kind, type Sea, seas, type Shot } from '../rules.ts'
import { texture, type Pixels } from './pixels.ts'

const ink = '#071b39'
const steel = '#3f6486'
const ice = '#a3d1e4'
const white = '#f4ffff'
const gold = '#ffbf38'
const red = '#fa4534'

function ship(p: Pixels) {
  // Signal mast, rigging, radar and funnel
  p.line(steel, 6, 31, 62, 8)
  p.line(steel, 64, 9, 103, 28)

  p.box(ink, 62, 0, 2, 20)
  p.box(ink, 55, 9, 17, 2)
  p.box(ink, 54, 7, 2, 3)
  p.box(ink, 71, 7, 2, 3)
  p.box(ink, 68, 4, 1, 13)
  p.box(white, 64, 11, 2, 5)
  p.box('#be2531', 43, 2, 11, 6)
  p.box(red, 47, 1, 15, 5)
  p.box('#ff8541', 53, 1, 9)
  p.box('#ffed99', 56, 2, 2, 2)

  p.box(ink, 35, 13, 2, 17)
  p.box(ink, 31, 18, 10, 2)
  p.box(ink, 39, 16, 11, 13)
  p.box(steel, 40, 18, 9, 8)
  p.box(ice, 46, 18, 3, 6)
  p.box(red, 40, 20, 9, 3)
  p.box('#ff9257', 46, 20, 3, 3)

  p.box(ink, 81, 10, 1, 15)
  p.box(ink, 79, 13, 5)

  // Stepped superstructure
  p.box(ink, 29, 25, 64, 9)
  p.box(steel, 31, 26, 60, 6)
  p.box(ice, 41, 26, 50, 4)
  p.box(white, 40, 26, 52)
  p.box(ink, 51, 21, 32, 10)
  p.box(ice, 53, 22, 28, 8)
  p.box(steel, 53, 22, 8, 8)
  p.box(white, 61, 22, 20, 2)
  p.box(ink, 54, 15, 24, 8)
  p.box(ink, 52, 14, 28, 2)
  p.box(white, 53, 14, 26)
  p.box('#339ac5', 55, 16, 22, 4)
  p.box('#89faff', 60, 16, 17, 2)
  for (let x = 58; x <= 74; x += 5) p.box(ink, x, 16, 2, 4)
  p.box(white, 55, 21, 23)
  for (const x of [44, 48, 56, 64, 69, 74, 85]) p.box(ink, x, 27, 2, 2)

  for (const x of [13, 97]) {
    const back = x < 60
    p.line(ink, x + 5, 26, x + (back ? -10 : 24), 21, 3)
    p.line(ice, x + 5, 26, x + (back ? -10 : 24), 21)
    p.box(ink, x, 26, 14, 5)
    p.box(ink, x + 2, 24, 10, 4)
    p.box(ice, x + 2, 26, 10, 3)
    p.box(white, x + 3, 25, 8)
    p.box(steel, x + 1, 27, 5, 3)
  }

  for (let x = 2; x < 124; x += 5) p.box(ink, x, 29, 1, 4)
  p.box(steel, 2, 29, 121)
  p.box(ink, 1, 24, 1, 10)
  p.box(ink, 122, 23, 1, 8)

  // Hull, waterline and pennant number
  for (let y = 0; y < 16; y++) {
    const x = Math.floor(y * 0.8)
    p.box(ink, x, 32 + y, 125 - x - Math.floor(y * 1.13))

    if (y > 1 && y < 14) {
      const color = y < 4 ? white : y < 8 ? '#769bbb' : y < 11 ? steel : '#c82c33'
      p.box(color, x + 3, 32 + y, 119 - x - Math.floor(y * 1.13))
    }
  }

  p.box(ink, 99, 31, 28, 3)
  p.box(white, 106, 33, 18)
  p.box(red, 15, 43, 92, 2)
  p.box('#ff7941', 62, 43, 31)
  p.box(ink, 17, 37, 60, 4)
  for (let x = 19; x < 75; x += 6) p.box(x % 5 ? gold : ice, x, 38, 3, 2)

  p.box(white, 88, 36, 5, 6)
  p.box(steel, 90, 37, 1, 4)
  p.box(white, 95, 36, 5, 2)
  p.line(white, 98, 38, 96, 40, 2)
  p.box(ink, 111, 36, 3, 2)
}

const liveries = {
  patrol: ['#537a9a', '#a1cce0', '#ffb529'],
  scout: ['#207e9b', '#76ede3', '#49f9e5'],
  armor: ['#625c89', '#bbb7e6', '#ff9b29'],
  raider: ['#43537c', '#79a5c5', '#ff5b3e'],
  boss: ['#413956', '#96748e', '#ff4733'],
} as const

const flagships = {
  bay: liveries.boss,
  port: ['#9d292f', '#ff9866', '#ffcc39'],
  ice: ['#3284bf', '#e5feff', '#76faff'],
  trench: ['#322766', '#9e6bde', '#42ffbc'],
  storm: ['#263c6a', '#7b97bd', '#ffdc35'],
  lava: ['#592540', '#cb5251', '#ff9b16'],
} as const

function submarine(p: Pixels, kind: Kind, sea: Sea = 'bay') {
  const [base, light, stripe] = kind === 'boss' ? flagships[sea] : liveries[kind]
  const heavy = kind === 'boss' || kind === 'armor'

  p.box(ink, 4, 24, 17, 4)

  for (const y of [17, 28]) {
    p.box(ink, 1, y, 5, 8)
    p.box(gold, 2, y + 1, 3, 6)
    p.box('#fff29c', 2, y + 1, 1, 4)
  }

  p.box(ink, 0, 24, 8, 4)
  p.box(steel, 1, 25, 6, 2)

  for (let i = 0; i < 12; i++) {
    p.box(ink, 8 + i, 11 + i, 5, 27 - 2 * i)
    if (i > 0) p.box(base, 8 + i, 13 + i, 3, 23 - 2 * i)
  }

  p.box(stripe, 9, 16, 4, 3)

  p.box(ink, 53, 1, 4, 12)
  p.box(ink, 54, 1, 9, 4)
  p.box(light, 54, 2, 6)
  p.box(stripe, 61, 2, 2, 2)
  p.box(ink, 45, 4, 2, 9)

  p.box(ink, 40, 9, 23, 10)
  p.box(ink, 44, 7, 15, 3)
  p.box(base, 42, 10, 19, 7)
  p.box(light, 44, 9, 15, 2)
  p.box(ink, 52, 11, 9, 3)
  p.box(stripe, 54, 11, 2, 2)
  p.box(stripe, 58, 11, 2, 2)

  if (heavy) {
    p.box(ink, 28, 1, 2, 17)
    p.box(ink, 24, 4, 10, 3)
    p.box(ink, 25, 10, 13, 7)
    p.box(light, 27, 11, 9, 3)
    p.box(ink, 67, 11, 10, 7)
    p.line(ink, 72, 12, 83, 8, 2)
  }

  p.oval(ink, 55, 25, 44, 12)
  p.box(ink, 33, 13, 44, 25)
  p.oval(base, 55, 25, 42, 10)
  p.box(base, 33, 15, 45, 21)
  p.oval(light, 56, 21, 39, 6)
  p.box(light, 33, 15, 45, 8)
  p.box(white, 36, 15, 39)
  p.box(light, 26, 17, 8)
  p.oval('#122e51', 55, 29, 39, 6)
  p.box('#122e51', 32, 28, 46, 7)
  p.box('#254968', 40, 33, 36, 2)
  p.box(stripe, 21, 26, 72, 2)

  p.box(ink, 10, 22, 20, 6)
  p.box(base, 10, 23, 19, 3)
  p.box(light, 11, 23, 16)
  p.box(ink, 33, 17, 2, 15)
  p.box(stripe, 35, 16, 4, 17)

  for (let x = 46; x <= 80; x += 10) {
    if (heavy) p.box(ink, x - 2, 18, 9, 12)
    p.oval(ink, x + 2, 22, 4)
    p.oval(stripe, x + 2, 22, 2)
    p.box('#fff7be', x + 1, 20, 3, 2)
  }

  p.box(ink, 85, 21, 12, 4)
  p.box(stripe, 87, 22, 8, 2)
  p.box(white, 81, 17, 7)
  p.box(ink, 86, 29, 7)

  if (kind === 'raider' || kind === 'boss') {
    for (let x = 45; x < 79; x += 9) p.line(stripe, x, 33, x + 3, 30, 2)
  }

  if (kind === 'boss' && sea !== 'bay') {
    if (sea === 'trench') {
      p.box(ink, 40, 18, 43, 10)

      for (let i = 0; i < 3; i++) {
        p.oval(stripe, 47 + i * 14, 23, 5, 3)
        p.box(ink, 46 + i * 14, 20, 2, 7)
      }
    } else if (sea === 'storm') {
      for (let x = 41; x < 80; x += 13) {
        p.line(stripe, x, 19, x + 7, 25, 2)
        p.line(stripe, x + 6, 25, x + 12, 19, 2)
      }
    } else {
      const count = sea === 'lava' ? 6 : 3

      for (let i = 0; i < count; i++) {
        const x = i < 3 ? 66 + i * 7 : 9 + i * 7
        p.line(ink, x, 15, x - 5, 5, 4)
        p.line(sea === 'ice' ? white : stripe, x + 1, 14, x - 4, 6, 2)
      }
    }
  }
}

function mine(p: Pixels) {
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4
    const x = 10 + Math.cos(a) * 10
    const y = 10 + Math.sin(a) * 10

    p.line(ink, 10, 10, x, y, 4)
    p.box('#fd845f', x + 1, y + 1, 2, 2)
  }

  p.oval(ink, 12, 12, 9)
  p.oval('#52628a', 12, 12, 7)
  p.oval('#2b294a', 12, 13, 6)
  p.box('#b4dfef', 8, 6, 5)
  p.box('#b4dfef', 6, 8, 2, 2)
  p.oval('#a71735', 12, 13, 4)
  p.oval('#ff4130', 12, 12, 3)
  p.box('#ffe574', 11, 11, 3, 3)
}

function seeker(p: Pixels) {
  const violet = '#a54cff'
  const pink = '#ff96ff'

  p.box(ink, 10, 0, 4, 21)
  p.box(ink, 8, 2, 8, 18)
  p.box(ink, 6, 6, 12, 12)

  for (let i = 0; i < 5; i++) {
    p.box(ink, 5 - i, 11 + i, 14 + i * 2, 7)
    p.box(violet, 6 - i, 13 + i, 12 + i * 2, 3)
  }

  p.box(pink, 10, 3, 4, 5)
  p.box(white, 11, 2, 2, 5)
  p.box(violet, 8, 7, 8, 11)
  p.box('#521477', 13, 8, 3, 10)
  p.box(white, 9, 8, 2, 8)
  p.box(ink, 8, 10, 8, 3)
  p.box(pink, 9, 11, 6)
  p.box(pink, 10, 19, 4, 3)
  p.box(white, 11, 19, 2, 5)
}

const specials = ['fan', 'split', 'shard', 'hover', 'cross'] as const

export const shotColors: Record<Shot, number> = {
  mine: 0xff3928, seeker: 0xef45ff, fan: 0xff8a21, split: 0x54efff,
  shard: 0x54efff, hover: 0x48ff9b, cross: 0xffdf35,
}

function special(p: Pixels, shot: typeof specials[number]) {
  const color = `#${shotColors[shot].toString(16)}`

  if (shot === 'hover') {
    p.oval(ink, 12, 12, 10)
    p.oval(color, 12, 12, 8)
    p.oval('#123554', 12, 12, 5)
    p.box(ink, 0, 9, 24, 6)
    p.box(color, 1, 11, 22, 2)
    p.box(white, 10, 5, 4, 4)
  } else if (shot === 'split' || shot === 'shard') {
    for (const x of shot === 'split' ? [7, 17] : [12]) {
      for (let y = 1; y <= 21; y++) {
        const half = 5 - Math.floor(Math.abs(y - 11) / 2)
        p.box(ink, x - half - 1, y, half * 2 + 3)
        if (half > 0) p.box(color, x - half + 1, y, half * 2 - 1)
      }

      p.box(white, x - 1, 7, 2, 7)
    }
  } else {
    for (const sign of [-1, 1]) {
      p.line(ink, 9, 2, 9 + sign * 8, 14, 6)
      p.line(color, 11, 4, 11 + sign * 8, 15, 3)
    }

    p.box(ink, 9, 6, 7, 17)
    p.box(shot === 'fan' ? '#ff5735' : color, 11, 9, 3, 12)
    p.box(white, 11, 4, 3, 7)
  }
}

export function makeSprites(scene: Scene) {
  if (scene.textures.exists('ship')) return

  texture(scene, 'ship', 128, 48, ship)

  for (const kind of Object.keys(liveries) as Kind[]) {
    texture(scene, kind, 100, 38, p => submarine(p, kind))
  }

  for (const sea of seas) {
    if (sea !== 'bay') texture(scene, `boss-${sea}`, 100, 38, p => submarine(p, 'boss', sea))
  }

  texture(scene, 'mine', 24, 24, mine)
  texture(scene, 'seeker', 24, 24, seeker)
  for (const shot of specials) texture(scene, shot, 24, 24, p => special(p, shot))

  texture(scene, 'charge', 14, 20, p => {
    p.box(ink, 0, 0, 14, 5)
    p.box(ink, 1, 3, 12, 14)
    p.box(ink, 3, 15, 8, 5)
    p.box(gold, 1, 1, 3, 3)
    p.box(gold, 10, 1, 3, 3)
    p.box('#f08023', 3, 5, 8, 11)
    p.box(gold, 3, 5, 6, 11)
    p.box(gold, 5, 16, 4, 2)
    p.box(white, 4, 6, 2, 7)
    p.box(ink, 3, 9, 8, 2)
  })
}
