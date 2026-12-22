import assert from 'node:assert/strict'
import { test } from 'node:test'

import { load, save, storageError } from '../src/profile.ts'

test('restoring a pending computer turn replays moves and rejects corrupt or post-win history', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })

  const profile = load()
  profile.match.game.play({ at: 112, ply: 0, stone: 1 })
  save(profile)
  const restored = load()
  assert.ok(restored.match.computerTurn)
  assert.equal(restored.match.game.board[112], 1)

  const warn = t.mock.method(console, 'warn', () => {})
  const data = JSON.parse(store.get('gomoku.v1')!)
  for (const moves of [[112, 112], [225], [0, 15, 1, 16, 2, 17, 3, 18, 4, 19]]) {
    store.set('gomoku.v1', JSON.stringify({ ...data, moves }))
    assert.equal(load().match.game.moves.length, 0)
    assert.equal(storageError, 'invalid')
  }
  assert.equal(warn.mock.callCount(), 3)
})
