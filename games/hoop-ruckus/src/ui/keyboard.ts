import { actions, bind, most, nameKey, together, unbind, usable, type Board, type Keys, type Layout, type Slot } from './keys.ts'
import type { Words } from './locale.ts'

const dialog = document.querySelector<HTMLDialogElement>('#keyboard')!
const boards = dialog.querySelector<HTMLElement>('#boards')!
const note = dialog.querySelector<HTMLElement>('#keys-note')!
const tabs = dialog.querySelectorAll<HTMLButtonElement>('[data-board]')

const nameOf = ({ board, action, index }: Slot) => `${board} ${action} ${index}`

interface Host {
  words: () => Words
  keys: () => Keys
  // Keeps new keys for some boards, or goes back to the usual ones where there are none.
  keep: (changed: { [board in Board]?: Layout | undefined }) => void
}

// The screen for looking up keys and choosing others.
export function keyScreen({ words, keys, keep }: Host) {
  // One person's board, or the two halves of a shared keyboard.
  let shown: readonly Board[] = ['solo']
  // The slot that takes the next key pressed.
  let waiting: Slot | null = null
  // The key that just filled a slot, until it comes back up.
  let caught = ''

  // The other half of the keyboard has jobs with the same names.
  const job = (slot: Slot, near = slot.board) => {
    const t = words()
    return slot.board === near ? t.jobs[slot.action] : `${t.jobs[slot.action]} (${t.sides[slot.board as 'left' | 'right']})`
  }

  function cap(slot: Slot, code: string | undefined) {
    const t = words()
    const button = document.createElement('button')
    const active = waiting !== null && nameOf(waiting) === nameOf(slot)
    button.className = 'cap'
    button.classList.toggle('add', !code)
    button.classList.toggle('waiting', active)
    button.dataset.slot = nameOf(slot)
    button.textContent = active ? '…' : code ? nameKey(code, t) : '+'
    button.setAttribute('aria-label', code ? t.changeKey(job(slot), nameKey(code, t)) : t.addKey(job(slot)))
    button.addEventListener('click', () => {
      waiting = active ? null : slot
      render(active ? '' : code ? t.pressKey(job(slot)) : t.pressMore(job(slot)), slot)
    })
    return button
  }

  function table(board: Board, layout: Layout) {
    const list = document.createElement('ul')
    list.append(...actions.map(action => {
      const row = document.createElement('li')
      const name = document.createElement('span')
      name.textContent = words().jobs[action]
      const caps = document.createElement('div')
      const codes = layout[action]
      caps.append(...codes.map((code, index) => cap({ board, action, index }, code)))
      if (codes.length < most) caps.append(cap({ board, action, index: codes.length }, undefined))
      row.append(name, caps)
      return row
    }))
    if (shown.length === 1) return list

    const half = document.createElement('section')
    const title = document.createElement('h3')
    title.textContent = words().sides[board as 'left' | 'right']
    half.append(title, list)
    return half
  }

  // Draws everything again, which replaces the buttons, so the focus goes back to a slot.
  function render(message = '', focus: Slot | null = null) {
    const all = keys()
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(shown.includes(tab.dataset.board as Board)))
    boards.classList.toggle('two', shown.length > 1)
    boards.replaceChildren(...shown.map(board => table(board, all[board])))
    note.textContent = message || words().keysNote
    note.classList.toggle('asking', waiting !== null)
    if (!focus) return
    const slots = [focus, { ...focus, index: 0 }].map(slot => boards.querySelector<HTMLElement>(`[data-slot="${nameOf(slot)}"]`))
    slots.find(Boolean)?.focus()
  }

  function store(next: Keys) {
    keep(Object.fromEntries(shown.map(board => [board, next[board]])))
  }

  // Puts the key somebody pressed where they asked for it, and says what else that changed.
  function fill(slot: Slot, code: string) {
    const t = words()
    const old = keys()[slot.board][slot.action][slot.index]
    const { keys: next, from } = bind(keys(), slot, code)
    const name = nameKey(code, t)
    const other = from && job(from, slot.board)
    waiting = null
    if (next) store(next)

    let message = t.keySet(job(slot), name)
    if (other) message = !next ? t.onlyKey(name, other) : old ? t.keyTraded(name, other, nameKey(old, t)) : t.keyMoved(name, other)
    render(message, slot)
  }

  function remove(slot: Slot) {
    const t = words()
    const next = keys()[slot.board][slot.action][slot.index] ? unbind(keys(), slot) : keys()
    waiting = null
    if (next) store(next)
    render(next ? '' : t.lastKey(job(slot)), slot)
  }

  // Listens ahead of everything else on the page while a slot is waiting.
  window.addEventListener('keydown', event => {
    if (!waiting) return
    const slot = waiting
    const { code } = event
    event.stopImmediatePropagation()

    // The press that opened the slot may still be held down.
    if (event.repeat) event.preventDefault()
    else if (code === 'Escape') {
      event.preventDefault()
      waiting = null
      render('', slot)
    } else if (code === 'Backspace' || code === 'Delete') {
      event.preventDefault()
      remove(slot)
    } else if (event.ctrlKey || event.altKey || event.metaKey || !usable(code)) {
      // Shortcuts of the browser still work, but Tab may not wander off in the middle of this.
      if (code === 'Tab') event.preventDefault()
      note.textContent = words().badKey
    } else {
      event.preventDefault()
      caught = code
      fill(slot, code)
    }
  }, true)

  // The same press must not also click the button it was meant for.
  window.addEventListener('keyup', event => {
    if (event.code !== caught) return
    event.preventDefault()
    event.stopImmediatePropagation()
    caught = ''
  }, true)

  dialog.addEventListener('click', event => {
    if (!waiting || (event.target as Element).closest('.cap')) return
    waiting = null
    render()
  })
  dialog.addEventListener('close', () => {
    waiting = null
  })

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      waiting = null
      shown = together(tab.dataset.board as Board)
      render()
    })
  }
  dialog.querySelector('#usual-keys')!.addEventListener('click', () => {
    waiting = null
    keep(Object.fromEntries(shown.map(board => [board, undefined])))
    render(words().keysBack)
  })

  return {
    render,
    open(board: Board) {
      shown = together(board)
      render()
      dialog.showModal()
      dialog.scrollTop = 0
    },
  }
}

// Every key and what it does, for the help. Walking keys go together, one set after another.
export function listKeys(target: Element, layout: Layout, t: Words) {
  const item = (codes: readonly string[], text: string) => {
    const line = document.createElement('span')
    line.append(...codes.map(code => {
      const cap = document.createElement('kbd')
      cap.textContent = nameKey(code, t)
      return cap
    }), text)
    return line
  }
  const ways = ['up', 'left', 'down', 'right'] as const
  const sets = Array.from({ length: most }, (_, i) => ways.flatMap(way => layout[way][i] ?? [])).flat()
  target.replaceChildren(item(sets, t.move), ...actions.slice(ways.length).map(action => item(layout[action], t.jobs[action])))
}
