import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { isMapId } from '../src/maps/index.ts'
import { isQuality } from '../src/render/quality.ts'
import type { Place } from './shared/page.ts'
import { given } from './shared/paths.ts'
import { openStudio } from './shared/studio.ts'

const usage = `Takes pictures of places on a map, or of what is in the hands, in the real renderer.

  npm run film -w @tatogames/signal-break -- <map> [<eye> <target>]... [options]

Places are metres to the east, up and to the south, such as 89.4,5.9,48. Without
any, it looks from the start of the attackers towards A.

  --gear <name>     hold something: "AK-47", knife, device, he, flash, smoke
  --press <key>     hold down fire, aim, reload or crouch
  --ticks <n>       for so many ticks of 1/64 s (32)
  --plain-sky       show the sky in magenta, and with it every hole
  --quality <name>  performance, balanced or high (high)
  --width <pixels>  the width of each picture (640)
  --columns <n>     how many stand side by side (3)
  --out <file>      where to save them as one JPEG`

const { positionals: [map, ...rest], values } = parseArgs({
  allowPositionals: true,
  options: {
    gear: { type: 'string' }, press: { type: 'string', default: '' }, ticks: { type: 'string', default: '32' },
    'plain-sky': { type: 'boolean', default: false }, quality: { type: 'string', default: 'high' },
    width: { type: 'string', default: '640' }, columns: { type: 'string', default: '3' },
    out: { type: 'string', default: join(tmpdir(), 'signal-break-film.jpg') },
  },
})
const { gear, press, quality } = values, width = Number(values.width), out = given(values.out)
const places = rest.map(text => text.split(',').map(Number))
if (!isMapId(map) || !isQuality(quality) || places.length % 2 || places.some(p => p.length !== 3 || !p.every(Number.isFinite)) ||
  !['', 'fire', 'aim', 'reload', 'crouch'].includes(press)) {
  console.error(usage)
  process.exit(1)
}

const studio = await openStudio(map, { quality, width: 2 * width, height: Math.round(2 * width * 9 / 16) })
try {
  await studio.call('calm')
  if (gear) await studio.call('equip', gear)
  else await studio.call('hideHands')
  // Nobody reloads a full magazine.
  if (press === 'reload') await studio.call('play', 16, { fire: true })
  if (press) await studio.call('play', Number(values.ticks), { [press]: true })
  if (values['plain-sky']) await studio.call('plainSky')

  const { levels } = await import('../src/maps/index.ts'), { spawns: { attacker: { x, y, z } }, sites: { a } } = levels[map]
  if (!places.length) places.push([x, y + 1.6, z], [a.x, a.y + 1.6, a.z])
  const shots = Array.from({ length: places.length / 2 }, (_, i) =>
    ({ label: `${i + 1}`, eye: places[2 * i] as unknown as Place, target: places[2 * i + 1] as unknown as Place }))
  const picture = await studio.call('sheet', shots, width, Number(values.columns))
  writeFileSync(out, Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'))
  for (const message of studio.messages()) console.warn(message)
  console.log(out)
} finally {
  await studio.close()
}
