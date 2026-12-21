import { preferredLanguage, rememberGame, setLanguage } from '@tatogames/platform'

import { id } from '../game.json'
import { button, display, languages, localize, numbers } from './hud.ts'
import { words } from './locale.ts'
import { profile, save, storageError } from './profile.ts'
import { Session, type Gesture, type State } from './session.ts'
import { enableSound } from './sound.ts'
import { View } from './view.ts'

const canvas = document.querySelector('canvas')!
const dialog = document.querySelector('dialog')!
const desktop = !matchMedia('(pointer: coarse) and (hover: none)').matches
const context = desktop ? canvas.getContext('webgl2', { antialias: true }) : null
const view = context ? new View(canvas, context) : null
const session = new Session()

let language = preferredLanguage()
let languageError = false
let fallback = false
let locked = false
let dragging = false
let frame = 0
let last = 0

function notice() {
  const t = words[language]
  let text = storageError || languageError ? t.storage : ''
  if (fallback && session.state === 'playing') text = t.fallback
  if (!desktop) text = t.unavailable
  else if (!context) text = t.webgl
  else if (context.isContextLost()) text = t.lost

  document.getElementById('notice')!.textContent = text
  button('enter').disabled = !context || context.isContextLost()
}

function draw(now: number) {
  frame = 0
  if (!view) return

  if (!context?.isContextLost()) session.draw(view, Math.max(0, now - last) / 1000)
  display(session, view, language)
  last = now

  if (session.animating) invalidate()
}

// A stationary table is rendered only when an input or the layout changes.
function invalidate() {
  if (!frame) frame = requestAnimationFrame(draw)
}

function state(next: State) {
  dragging = false
  session.cancel()
  session.state = next
  document.body.dataset.state = next
  last = performance.now()

  if (next !== 'playing' && document.pointerLockElement === canvas) document.exitPointerLock()
  notice()
  invalidate()
}

function pause() {
  if (session.state === 'playing') state('paused')
}

function unlocked(error: unknown) {
  console.warn('Mouse lock unavailable; using window-relative movement', error)
  fallback = true
  notice()
}

function play() {
  if (!view || context?.isContextLost() || dialog.open || session.state === 'playing') return

  state('playing')
  canvas.focus()
  enableSound(profile.sound)

  if (!canvas.requestPointerLock) return unlocked('Pointer Lock API unavailable')

  // Pointer lock must be requested directly from a click or keystroke.
  // Older browsers signal the result only through pointerlockchange/error.
  canvas.requestPointerLock()?.catch((error: unknown) => {
    if (!(error instanceof DOMException)) throw error
    if (!fallback) unlocked(error)
  })
}

document.addEventListener('pointerlockchange', () => {
  const previous = locked
  locked = document.pointerLockElement === canvas

  if (locked) {
    fallback = false
    if (session.state !== 'playing') document.exitPointerLock()
  } else if (previous) pause()

  notice()
})

document.addEventListener('pointerlockerror', event => {
  if (!fallback) unlocked(event)
})

function edit() {
  if (session.game.rolling) return
  session.free = session.note = null

  if (session.state === 'edit') play()
  else state('edit')
}

function guide() {
  pause()
  dialog.showModal()
}

function reset(undo = false) {
  session.reset(undo)
  invalidate()
}

function overhead() {
  session.cancel()
  session.free = null
  session.top = !session.top
  invalidate()
}

function placeCursor() {
  if (!view) return

  // Placement and calling use the full table, even if a pocket was off camera.
  session.draw(view, 0)
  const point = view.project(session.game.cue)!
  session.pointAt(view, point.x, point.y)
  invalidate()
}

canvas.addEventListener('contextmenu', event => event.preventDefault())
canvas.addEventListener('click', () => {
  if (session.state === 'ready' || session.state === 'paused') play()
})

// Mouse events report each button in a chord; pointerdown only reports the first.
canvas.addEventListener('mousedown', event => {
  if (!view || dialog.open) return
  if (session.state === 'edit') {
    const point = session.pointAt(view, event.clientX, event.clientY)
    const id = session.pick(point)
    session.note = null

    if (event.button === 2) {
      session.cancel()
      if (id) session.game.remove(id)
    } else if (event.button === 0) {
      if (session.selected !== null) session.drop()
      else if (id !== null) {
        session.selected = id
        dragging = true
      }
    }
  } else if (session.state === 'playing') {
    if (event.button === 2) {
      session.begin('call')
      if (session.gesture === 'call') placeCursor()
    } else if (event.button === 0) {
      if (session.gesture === 'call') {
        const { x, y } = session.cursor
        session.nominate(view.unproject(x, y))
      } else session.begin('zoom')
    }
  }

  invalidate()
})

window.addEventListener('mouseup', event => {
  if (dragging && event.button === 0) {
    session.drop()
    dragging = false
  } else if (event.button === 2) session.finish('call')
  else if (event.button === 0) session.finish('zoom')

  invalidate()
})

window.addEventListener('mousemove', event => {
  if (!view || dialog.open) return

  if (session.state === 'edit') {
    if (session.selected === null) return
    session.pointAt(view, event.clientX, event.clientY)
  } else if (session.state === 'playing') {
    const { movementX: dx, movementY: dy } = event
    session.fine = event.shiftKey

    if (session.gesture === 'call' || session.gesture === 'move') {
      if (locked || session.gesture === 'move') {
        session.pointAt(view, session.cursor.x + dx, session.cursor.y + dy)
      } else session.pointAt(view, event.clientX, event.clientY)
    } else {
      const rolling = session.game.rolling
      session.move(dx, dy, event.timeStamp)
      if (!rolling && session.game.rolling) last = performance.now()
    }
  } else return

  invalidate()
})

const gestures: Record<string, Gesture> = { KeyS: 'stroke', KeyE: 'spin', KeyV: 'pan', KeyM: 'move' }

window.addEventListener('keydown', event => {
  if (!view || dialog.open || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
  if (event.repeat) return
  const code = event.code

  if (code === 'KeyH') guide()
  else if (code === 'Escape') {
    if (session.state === 'edit') state('ready')
    else pause()
  } else if (code === 'KeyB') edit()
  else if (code === 'KeyR') reset()
  else if (code === 'KeyZ') reset(true)
  else if (code === 'KeyT' && session.state !== 'edit') overhead()
  else if (code === 'Enter' && !(event.target instanceof Element && event.target.closest('button, a'))) play()
  else if (session.state === 'playing') {
    session.fine = event.shiftKey
    const action = gestures[code]

    if (action) {
      session.begin(action)
      if (action === 'move' && session.gesture === 'move') placeCursor()
    }
  }

  invalidate()
})

window.addEventListener('keyup', event => {
  const action = gestures[event.code]
  session.fine = event.shiftKey
  if (action) session.finish(action)
  invalidate()
})

for (const [i, number] of numbers.entries()) {
  number.addEventListener('click', () => {
    if (session.state !== 'edit') return

    session.cancel()
    session.note = null
    session.selected = i + 1
    invalidate()
  })
}

function clearTable() {
  reset()
  for (const b of session.game.balls.slice(1)) session.game.remove(b.id)
}

button('straight').addEventListener('click', () => {
  reset()
  session.game.straight()
})

button('save').addEventListener('click', () => {
  profile.layout = session.game.balls.map(({ x, z, pocket }) => pocket === null ? { x, z } : null)
  save()
  if (!storageError) session.note = 'saved'
  notice()
  invalidate()
})

button('load').addEventListener('click', () => {
  if (!profile.layout) return
  clearTable()
  profile.layout.forEach((point, i) => {
    if (point) session.game.place(i, point)
  })
  session.note = 'loaded'
})

button('enter').addEventListener('click', play)
button('help').addEventListener('click', guide)
button('top').addEventListener('click', overhead)
button('edit').addEventListener('click', edit)
button('done').addEventListener('click', edit)
button('empty').addEventListener('click', clearTable)
button('undo').addEventListener('click', () => reset(true))
button('reset').addEventListener('click', () => reset())

button('sound').addEventListener('click', () => {
  profile.sound = !profile.sound
  enableSound(profile.sound)
  save()
  notice()
  invalidate()
})

for (const key of ['sensitivity', 'power', 'spinStrength', 'cueDots', 'invert', 'follow'] as const) {
  const field = document.querySelector<HTMLInputElement>(`#${key}`)!
  const checkbox = key === 'cueDots' || key === 'invert' || key === 'follow'
  if (checkbox) field.checked = profile[key]
  else field.valueAsNumber = profile[key]

  if (key === 'spinStrength') {
    // Range inputs snap off-step values. Use the displayed setting for the first shot too.
    profile.spinStrength = field.valueAsNumber

    const value = document.getElementById('spinValue')!
    const showStrength = () => {
      const percent = `${Math.round(field.valueAsNumber * 100)}%`
      value.textContent = percent
      field.setAttribute('aria-valuetext', percent)
    }

    showStrength()
    field.addEventListener('input', showStrength)
  }

  field.addEventListener('change', () => {
    if (checkbox) profile[key] = field.checked
    else profile[key] = field.valueAsNumber

    if (key === 'cueDots') {
      view?.setCueDots(profile.cueDots)
      invalidate()
    }

    save()
    notice()
  })
}

for (const choice of languages) {
  choice.addEventListener('click', () => {
    language = choice.lang === 'en' ? 'en' : 'zh'
    languageError = !setLanguage(language)
    localize(language)
    notice()
    invalidate()
  })
}

function suspend() {
  pause()
  dragging = false
  session.cancel()
  invalidate()
}

window.addEventListener('blur', suspend)
window.addEventListener('pagehide', suspend)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
})

canvas.addEventListener('webglcontextlost', () => {
  suspend()
  notice()
})

canvas.addEventListener('webglcontextrestored', () => {
  notice()
  invalidate()
})

new ResizeObserver(() => {
  view?.resize()
  invalidate()
}).observe(canvas)

if (!view) document.body.dataset.state = 'unsupported'
else view.setCueDots(profile.cueDots)

localize(language)
notice()
invalidate()

rememberGame(id)
