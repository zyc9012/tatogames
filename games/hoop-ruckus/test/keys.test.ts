import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Random } from '../src/simulation/random.ts'
import { actionOf, actions, bind, capFor, most, nameKey, restoreKeys, together, unbind, usable, usual, type Board, type Keys, type Slot } from '../src/ui/keys.ts'
import { words } from '../src/ui/locale.ts'

const boards: Board[] = ['solo', 'left', 'right']
const at = (board: Board, action: Slot['action'], index = 0): Slot => ({ board, action, index })

// Everything has a key, and no key does two things for the people who share a keyboard.
function check(keys: Keys, note?: string) {
  for (const group of [together('solo'), together('left')]) {
    const lists = group.flatMap(board => actions.map(action => keys[board][action]))
    assert.ok(lists.every(list => list.length > 0 && list.length <= most), note)
    assert.equal(new Set(lists.flat()).size, lists.flat().length, note)
    assert.ok(lists.flat().every(usable), note)
  }
}

test('the usual keys leave P free to pause, and Shift runs on both sides of a shared keyboard', () => {
  check(usual)
  for (const board of boards) assert.equal(actionOf(usual[board], 'KeyP'), null)
  assert.deepEqual(['ShiftLeft', 'ShiftRight'].map(code => boards.map(board => actionOf(usual[board], code))), [['run', 'run', null], ['run', null, 'run']])
})

test('a key that is taken trades places with the one it replaces, even with the other side', () => {
  const { keys, from } = bind(usual, at('solo', 'shoot'), 'KeyJ')
  assert.deepEqual([keys!.solo.shoot, keys!.solo.pass, from], [['KeyJ', 'KeyX', 'Space'], ['KeyK', 'KeyZ'], at('solo', 'pass')])
  assert.equal(usual.solo.pass[0], 'KeyJ')

  const across = bind(usual, at('left', 'up'), 'ArrowUp')
  assert.deepEqual([across.keys!.left.up, across.keys!.right.up, across.from], [['ArrowUp'], ['KeyW'], at('right', 'up')])
  // Somebody with the whole keyboard shares it with nobody.
  assert.equal(across.keys!.solo, usual.solo)
})

test('one more key moves over from another job, but never takes its last one', () => {
  const moved = bind(usual, at('solo', 'plan', 2), 'KeyZ')
  assert.deepEqual([moved.keys!.solo.plan, moved.keys!.solo.pass], [['KeyQ', 'KeyU', 'KeyZ'], ['KeyJ']])
  assert.deepEqual(bind(usual, at('left', 'run', 1), 'KeyF'), { keys: null, from: at('left', 'pass') })
  // Asking for a key the job already has changes nothing.
  assert.deepEqual(bind(usual, at('left', 'pass', 1), 'KeyF'), { keys: usual, from: null })

  assert.deepEqual(unbind(usual, at('solo', 'shoot', 1))!.solo.shoot, ['KeyK', 'Space'])
  assert.equal(unbind(usual, at('left', 'shoot')), null)
})

test('no amount of changing leaves a job without a key or a key with two jobs', () => {
  const random = new Random(4)
  const pick = <T>(list: readonly T[]) => list[Math.floor(random.next() * list.length)]!
  const codes = [...new Set(boards.flatMap(board => actions.flatMap(action => usual[board][action]))), 'KeyP', 'Enter', 'Digit1']
  let keys = usual
  let refused = 0
  for (let i = 0; i < 4000; i++) {
    const board = pick(boards)
    const action = pick(actions)
    const slot = at(board, action, Math.floor(random.next() * Math.min(most, keys[board][action].length + 1)))
    const next = random.next() < 0.2 ? unbind(keys, slot) : bind(keys, slot, pick(codes)).keys
    if (!next) refused++
    keys = next ?? keys
    check(keys, `step ${i}`)
    assert.deepEqual(restoreKeys(JSON.parse(JSON.stringify(keys))), keys)
  }
  assert.ok(refused > 50)
})

test('saved keys that make no sense go back to the usual ones, one keyboard at a time', () => {
  const { solo, left, right } = bind(usual, at('solo', 'run'), 'KeyP').keys!
  assert.deepEqual(restoreKeys({ solo }), { solo })
  assert.deepEqual(restoreKeys({ solo, left }), { solo })
  assert.deepEqual(restoreKeys({ left, right: { ...right, run: ['KeyW'] } }), {})
  for (const pass of [undefined, [], ['Escape'], ['KeyK'], ['KeyJ', 'KeyJ'], [5], 'KeyJ', ['KeyB', 'KeyN', 'KeyM', 'KeyV']]) {
    assert.deepEqual(restoreKeys({ solo: { ...solo, pass }, left, right }), { left, right }, JSON.stringify(pass))
  }
  for (const data of [null, 7, 'keys', [], { solo: null }]) assert.deepEqual(restoreKeys(data), {})
})

test('keys are named in the player’s language, and both Shift keys together are just Shift', () => {
  const codes = ['KeyJ', 'Digit4', 'ArrowUp', 'Slash', 'Space', 'ShiftRight', 'Numpad0', 'NumpadDecimal', 'NumpadEnter']
  assert.deepEqual(codes.map(code => nameKey(code, words.en)), ['J', '4', '↑', '/', 'Space', 'Right Shift', 'Num 0', 'Num .', 'Num Enter'])
  assert.deepEqual(codes.map(code => nameKey(code, words.zh)), ['J', '4', '↑', '/', '空格', '右 Shift', '小键盘 0', '小键盘 .', '小键盘 回车'])
  assert.deepEqual(boards.map(board => capFor(usual[board], 'run', words.en)), ['Shift', 'Left Shift', 'Right Shift'])
  for (const code of ['Escape', 'Tab', 'Backspace', 'ControlLeft', 'MetaRight', 'F5', 'CapsLock', '', 'KeyJJ']) assert.equal(usable(code), false, code)
})
