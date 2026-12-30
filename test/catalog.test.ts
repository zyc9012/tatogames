import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'

import { catalog, type Game } from '../scripts/catalog.ts'

function library(t: TestContext) {
  const site = mkdtempSync(join(tmpdir(), 'tatogames-catalog-'))
  t.after(() => rmSync(site, { recursive: true }))

  const dir = join(site, 'games')
  mkdirSync(dir)

  function add(id: string, fields: Partial<Game> = {}) {
    const root = join(dir, id)
    mkdirSync(root)

    const game: Game = {
      id,
      title: { en: 'Title', zh: '名称' },
      description: { en: 'Description', zh: '说明' },
      category: 'arcade',
      controls: ['keyboard'],
      icon: 'icon.svg',
      published: true,
      ...fields,
    }

    writeFileSync(join(root, 'game.json'), JSON.stringify(game))
    writeFileSync(join(root, 'index.html'), '<!doctype html>')
    if (game.published) writeFileSync(join(root, 'icon.svg'), `<svg><title>${id}</title></svg>`)
  }

  return { site, add, read: () => catalog(dir) }
}

test('discovers new entries and skips drafts that have no icon', t => {
  const { add, read } = library(t)
  add('wave')
  add('draft', { published: false })

  assert.deepEqual(read().map(game => game.id), ['wave'])

  add('orbit', { category: 'puzzle', controls: ['touch', 'gamepad'] })

  assert.deepEqual(read().map(game => game.id), ['orbit', 'wave'])
})

test('rejects mismatched game IDs, missing translations and invalid SVG icons', t => {
  for (const [fields, message] of [
    [{ id: 'different' }, /Invalid id/],
    [{ title: { en: 'Wave', zh: ' ' } }, /Invalid title/],
    [{ controls: ['telepathy'] as unknown as Game['controls'] }, /Invalid controls/],
    [{ icon: '../other/icon.svg' }, /Invalid icon/],
    [{ icon: 'art.png' }, /Invalid icon/],
    [{ icon: 'missing.svg' }, /Missing game file/],
  ] as const) {
    const { add, read } = library(t)
    add('wave', fields)
    assert.throws(read, message)
  }
})

test('the production site shares engine URLs only between their consumers', t => {
  const { site, add } = library(t)
  const dist = join(site, 'dist')

  writeFileSync(join(site, 'index.html'), '<script type="module">import "./platform.js"; console.log(__GAMES__)</script>')
  writeFileSync(join(site, 'platform.js'), 'console.log("shared-platform")')

  for (const engine of ['three', 'phaser']) {
    const dir = join(site, 'node_modules', engine)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: engine, type: 'module', main: 'index.js' }))
    writeFileSync(join(dir, 'index.js'), `console.log("engine:${engine}")`)
  }

  writeFileSync(join(site, 'node_modules/three/extra.js'), 'console.log("optional-addon")')

  function publish(id: string, engine: string, extra = '') {
    add(id)
    writeFileSync(join(site, 'games', id, 'index.html'),
      `<script type="module">import "../../platform.js"; import "${engine}"; ${extra} console.log("play:${id}")</script>`)
  }

  publish('orbit', 'three', 'import "three/extra.js";')
  publish('blocks', 'three')
  publish('wave', 'phaser')
  add('draft', { published: false })

  const build = () => execFileSync(process.execPath, [join(import.meta.dirname, '../scripts/site.ts'), 'build'], { cwd: site })
  build()

  // Follow the page's scripts and modulepreloads, independent of Vite's filenames.
  function scripts(page: string) {
    const dir = join(dist, page)
    const html = readFileSync(join(dir, 'index.html'), 'utf8')

    const files = Array.from(html.matchAll(/(?:src|href)="([^"]+\.js)"/g), match => {
      const path = resolve(dir, match[1]!)
      return { path, code: readFileSync(path, 'utf8') }
    })

    return (marker: string) => files.find(file => file.code.includes(marker))?.path
  }

  const lobby = scripts('')
  const orbit = scripts('games/orbit')
  const blocks = scripts('games/blocks')
  const wave = scripts('games/wave')

  assert.ok(lobby('shared-platform'))
  assert.equal(lobby('shared-platform'), orbit('shared-platform'))
  assert.equal(lobby('engine:'), undefined)

  assert.ok(orbit('engine:three'))
  assert.equal(orbit('engine:three'), blocks('engine:three'))
  assert.ok(orbit('optional-addon'))
  assert.equal(blocks('optional-addon'), undefined)
  assert.equal(orbit('engine:phaser'), undefined)

  assert.ok(wave('engine:phaser'))
  assert.ok(wave('play:wave'))
  assert.notEqual(wave('engine:phaser'), wave('play:wave'))
  assert.equal(wave('engine:three'), undefined)

  assert.equal(readFileSync(join(dist, 'games/orbit/icon.svg'), 'utf8'), '<svg><title>orbit</title></svg>')
  assert.equal(existsSync(join(dist, 'games/draft')), false)

  publish('towers', 'three')
  build()

  assert.equal(scripts('games/towers')('engine:three'), orbit('engine:three'))
})

test('browsers keep only files whose names change with the content', t => {
  const { site, add } = library(t)
  const dist = join(site, 'dist')
  writeFileSync(join(site, 'index.html'), '<script type="module">console.log(__GAMES__)</script>')
  cpSync(join(import.meta.dirname, '../public'), join(site, 'public'), { recursive: true })

  add('wave')
  writeFileSync(join(site, 'games/wave/index.html'), '<script type="module">console.log("play:wave")</script>')
  execFileSync(process.execPath, [join(import.meta.dirname, '../scripts/site.ts'), 'build'], { cwd: site })

  // Cloudflare matches * with anything and :name with anything up to a slash.
  const rules = readFileSync(join(dist, '_headers'), 'utf8').matchAll(/^(\/.+)\n {2}Cache-Control: .+ immutable$/gm)
  const kept = Array.from(rules, ([, path]) =>
    new RegExp(`^${path!.replaceAll('.', '\\.').replace('*', '.*').replace(/:\w+/g, '[^/]+')}$`))

  const files = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter(file => extname(file))
  const hashed = files.filter(file => /-[\w-]{8}\.\w+$/.test(file))
  assert.deepEqual(files.filter(file => kept.some(rule => rule.test(`/${file}`))), hashed)
  assert.deepEqual([...new Set(hashed.map(file => dirname(file)))].sort(), ['assets', 'games/wave'])
})
