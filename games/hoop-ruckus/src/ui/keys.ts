import type { Words } from './locale.ts'

// What a key can do, in the order the keys screen lists it.
export const actions = ['up', 'left', 'down', 'right', 'run', 'pass', 'shoot', 'shove', 'plan'] as const
export type Action = typeof actions[number]

// One person's keys, by what they do. The first of each is the one shown on screen. Keys
// go by where they sit (KeyboardEvent.code), so every keyboard layout keeps the same shape.
export type Layout = Readonly<Record<Action, readonly string[]>>
// One layout for somebody with the whole keyboard, and two for people with half of it each.
export type Board = 'solo' | 'left' | 'right'
export type Keys = Readonly<Record<Board, Layout>>
export interface Slot { board: Board; action: Action; index: number }

// Most keys that can do the same thing.
export const most = 3

export const usual: Keys = {
  solo: {
    up: ['ArrowUp', 'KeyW'], left: ['ArrowLeft', 'KeyA'], down: ['ArrowDown', 'KeyS'], right: ['ArrowRight', 'KeyD'], run: ['ShiftLeft', 'ShiftRight'],
    pass: ['KeyJ', 'KeyZ'], shoot: ['KeyK', 'KeyX', 'Space'], shove: ['KeyL', 'KeyC'], plan: ['KeyQ', 'KeyU'],
  },
  left: {
    up: ['KeyW'], left: ['KeyA'], down: ['KeyS'], right: ['KeyD'], run: ['ShiftLeft'],
    pass: ['KeyF'], shoot: ['KeyG'], shove: ['KeyH'], plan: ['KeyQ'],
  },
  // Windows lets go of Shift for as long as a number pad key is down, so the thumb runs there.
  right: {
    up: ['ArrowUp'], left: ['ArrowLeft'], down: ['ArrowDown'], right: ['ArrowRight'], run: ['ShiftRight', 'Numpad0'],
    pass: ['Comma', 'Numpad1'], shoot: ['Period', 'Numpad2'], shove: ['Slash', 'Numpad3'], plan: ['KeyM', 'NumpadDecimal'],
  },
}

// Esc always pauses, Tab moves the focus and Backspace clears a slot. Browsers and systems
// keep Ctrl, Alt, Cmd and the function keys to themselves.
const free = new RegExp(`^(${[
  'Key[A-Z]', 'Digit\\d', 'Arrow(Up|Left|Down|Right)', 'Shift(Left|Right)', 'Space', 'Enter', 'Home', 'End', 'PageUp', 'PageDown', 'Insert',
  'Comma', 'Period', 'Slash', 'Semicolon', 'Quote', 'Bracket(Left|Right)', 'Backslash', 'Minus', 'Equal', 'Backquote', 'Intl(Backslash|Ro|Yen)',
  'Numpad(\\d|Add|Subtract|Multiply|Divide|Decimal|Enter|Equal|Comma)',
].join('|')})$`)
export const usable = (code: string) => free.test(code)

// The boards in use at the same time, which therefore cannot share a key.
export const together = (board: Board): readonly Board[] => board === 'solo' ? ['solo'] : ['left', 'right']

export const actionOf = (layout: Layout, code: string) => actions.find(action => layout[action].includes(code)) ?? null

function find(keys: Keys, boards: readonly Board[], code: string): Slot | null {
  for (const board of boards) {
    const action = actionOf(keys[board], code)
    if (action) return { board, action, index: keys[board][action].indexOf(code) }
  }
  return null
}

// Puts a key in a slot, or closes the gap if there is none.
function put(keys: Keys, { board, action, index }: Slot, code: string | null): Keys {
  const list = [...keys[board][action]]
  if (code) list[Math.min(index, list.length)] = code
  else list.splice(index, 1)
  return { ...keys, [board]: { ...keys[board], [action]: list } }
}

// Gives a slot a new key. One that already does something else, which `from` tells, trades
// places with the key it replaces, or moves over if the slot was empty. The answer is no
// keys at all if that would leave something without any.
export function bind(keys: Keys, slot: Slot, code: string): { keys: Keys | null; from: Slot | null } {
  const old = keys[slot.board][slot.action][slot.index] ?? null
  const from = find(keys, together(slot.board), code)
  const same = from?.board === slot.board && from.action === slot.action
  if (same && !old) return { keys, from: null }
  if (from && !old && keys[from.board][from.action].length === 1) return { keys: null, from }

  return { keys: put(from ? put(keys, from, old) : keys, slot, code), from: same ? null : from }
}

// Takes a key away, unless it is the last one for the job.
export function unbind(keys: Keys, slot: Slot): Keys | null {
  return keys[slot.board][slot.action].length > 1 ? put(keys, slot, null) : null
}

// Whether these layouts could have come from this file: a few keys for everything, and
// none of them twice.
function sound(layouts: readonly unknown[]) {
  const codes = layouts.flatMap(layout => actions.flatMap(action => {
    const list: unknown = (layout as Partial<Layout> | null | undefined)?.[action]
    return Array.isArray(list) && list.length > 0 && list.length <= most ? list as unknown[] : [null]
  }))
  return codes.every(code => typeof code === 'string' && usable(code)) && new Set(codes).size === codes.length
}

// Reads the keys somebody has changed, and leaves out any that make no sense. The two halves
// of a shared keyboard come and go together.
export function restoreKeys(data: unknown): Partial<Keys> {
  if (!data || typeof data !== 'object') return {}
  const { solo, left, right } = data as Record<Board, Layout>
  return { ...(sound([solo]) ? { solo } : {}), ...(sound([left, right]) ? { left, right } : {}) }
}

const signs: Record<string, string> = {
  ArrowUp: '↑', ArrowLeft: '←', ArrowDown: '↓', ArrowRight: '→', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '\'',
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '\\', IntlRo: '\\', IntlYen: '¥',
  Add: '+', Subtract: '-', Multiply: '*', Divide: '/', Decimal: '.',
}

// What is printed on the keys here. Browsers that cannot tell get the names from a US keyboard.
let printed: ReadonlyMap<string, string> | null = null

export async function learnLayout() {
  const { keyboard } = navigator as Navigator & { keyboard?: { getLayoutMap: () => Promise<ReadonlyMap<string, string>> } }
  try {
    printed = await keyboard?.getLayoutMap() ?? null
  } catch (error) {
    // An embedding page can forbid it.
    if (!(error instanceof DOMException)) throw error
  }
}

export function nameKey(code: string, t: Words): string {
  const word = t.caps[code]
  if (word) return word
  if (code.startsWith('Numpad')) {
    const key = code.slice(6)
    return t.numpad(signs[key] ?? t.caps[key] ?? key)
  }
  const name = printed?.get(code) ?? signs[code] ?? code.replace(/^(Key|Digit)/, '')
  const capital = name.toUpperCase()
  return capital.length === 1 ? capital : name
}

// The key to show for something: its first one. Both Shift keys together are just Shift.
export function capFor(layout: Layout, action: Action, t: Words) {
  const list = layout[action]
  const shifts = list[0]!.startsWith('Shift') && list.includes('ShiftLeft') && list.includes('ShiftRight')
  return shifts ? 'Shift' : nameKey(list[0]!, t)
}

// The four keys somebody walks with, which is how people tell the two halves of a keyboard apart.
export const walking = (layout: Layout, t: Words) => (['up', 'left', 'down', 'right'] as const).map(way => nameKey(layout[way][0]!, t)).join(' ')
