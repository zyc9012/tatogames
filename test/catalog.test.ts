import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'

import { catalog, type Game } from '../scripts/catalog.ts'

function library(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'tatogames-catalog-'))
  t.after(() => rmSync(dir, { recursive: true }))

  function add(id: string, fields: Partial<Game> = {}) {
    const root = join(dir, id)
    mkdirSync(root)

    const game: Game = {
      id,
      title: { en: 'Title', zh: '名称' },
      description: { en: 'Description', zh: '说明' },
      category: 'arcade',
      controls: ['keyboard'],
      cover: 'cover.webp',
      published: true,
      ...fields,
    }

    writeFileSync(join(root, 'game.json'), JSON.stringify(game))

    writeFileSync(join(root, 'index.html'), '<!doctype html>')
    if (game.published) writeFileSync(join(root, 'cover.webp'), '')
  }

  return { add, read: () => catalog(dir) }
}

test('discovers new entries and skips drafts that have no cover', t => {
  const { add, read } = library(t)
  add('wave')
  add('draft', { published: false })

  assert.deepEqual(read().map(game => game.id), ['wave'])

  add('orbit', { category: 'puzzle', controls: ['touch'] })

  assert.deepEqual(read().map(game => game.id), ['orbit', 'wave'])
})

test('rejects mismatched game IDs, missing translations and invalid cover paths', t => {
  for (const [fields, message] of [
    [{ id: 'different' }, /Invalid id/],
    [{ title: { en: 'Wave', zh: ' ' } }, /Invalid title/],
    [{ cover: '../other/cover.png' }, /Invalid cover/],
    [{ cover: 'missing.webp' }, /Missing game file/],
  ] as const) {
    const { add, read } = library(t)
    add('wave', fields)
    assert.throws(read, message)
  }
})
