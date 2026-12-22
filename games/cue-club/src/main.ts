import { preferredLanguage, rememberGame, setLanguage } from '@tatogames/platform'

import { id } from '../game.json'
import { enterFullscreen, type FullscreenKeyboard } from './ui/fullscreen.ts'
import { button, display, displayClock, languages, localize, numbers } from './ui/hud.ts'
import { words } from './ui/locale.ts'
import { difficulties, Match, type MatchChoice, type MatchOptions } from './gameplay/match.ts'
import { layoutKey, profile, save, storageError } from './profile.ts'
import { Session, type Gesture, type State } from './gameplay/session.ts'
import { enableSound } from './sound.ts'
import { View } from './render/view.ts'

const canvas = document.querySelector('canvas')!
const guide = document.querySelector<HTMLDialogElement>('#guide')!
const settings = document.querySelector<HTMLDialogElement>('#settingsDialog')!
const setup = document.querySelector<HTMLDialogElement>('#setup')!
const confirmation = document.querySelector<HTMLDialogElement>('#confirmation')!
const { keyboard }: Navigator & { keyboard?: FullscreenKeyboard } = navigator
const desktop = !matchMedia('(pointer: coarse) and (hover: none)').matches
const context = desktop ? canvas.getContext('webgl2', { antialias: true }) : null
const view = context ? new View(canvas, context) : null
const session = new Session()

let language = preferredLanguage()
let languageError = false
let computerError = false
let fallback = false
let locked = false
let dragging = false
let frame = 0
let hudDirty = true
let last = 0
let clockAt = 0
let clockUpdate = 0
let focusTurn = false

function modalOpen() {
  return guide.open || settings.open || setup.open || confirmation.open
}

function notice(message?: string) {
  const t = words[language]
  let text = storageError || languageError ? t.storage : ''
  if (fallback && session.state === 'playing') text = t.fallback
  if (computerError && session.match?.computerTurn) text = t.computerError
  if (message) text = message
  if (!desktop) text = t.unavailable
  else if (!context) text = t.webgl
  else if (context.isContextLost()) text = t.lost

  document.getElementById('notice')!.textContent = text
  button('enter').disabled = !context || context.isContextLost()
  button('versus').disabled = button('enter').disabled
  button('computer').disabled = button('enter').disabled
}

function draw(now: number) {
  frame = 0
  if (!view) return

  const match = session.match
  updateClock()
  const turn = match?.turn
  const refresh = !context?.isContextLost() && session.draw(view, Math.max(0, now - last) / 1000)
  if (match && session.state === 'playing') {
    if ((!match.active && !match.computerTurn) || turn !== match.turn) handoff()
    if (match.computerTurn && !session.animating) {
      session.computer.think(match, () => {
        last = performance.now()
        invalidate()
      }, error => {
        console.warn('Cue Club computer turn failed', error)
        computerError = true
        pause()
      })
    }
  }

  if (hudDirty || refresh || !session.game.rolling) {
    display(session, view, language)
    hudDirty = false
  }
  if (focusTurn) {
    focusTurn = false
    document.querySelector<HTMLButtonElement>('#prompt .choices button:not([hidden]):enabled')?.focus()
  }
  last = now

  if (frame) return
  if (session.animating) frame = requestAnimationFrame(draw)
  else scheduleClock()
}

function invalidate() {
  clearTimeout(clockUpdate)
  hudDirty = true
  if (!frame) frame = requestAnimationFrame(draw)
}

// A still table needs a clock text update, not another WebGL render.
function scheduleClock() {
  const match = session.match
  if (session.state !== 'playing' || !match?.secondsLeft) return

  clockUpdate = window.setTimeout(() => {
    updateClock()
    if (session.state !== 'playing' || frame) return
    displayClock(match)
    scheduleClock()
  }, Math.ceil((match.secondsLeft % 1 || 1) * 1000))
}

function updateClock() {
  const now = performance.now()
  const elapsed = (now - clockAt) / 1000
  clockAt = now
  if (session.state === 'playing' && session.match?.elapse(elapsed)) handoff()
}

function state(next: State) {
  dragging = false
  session.cancel()
  session.state = next
  document.body.dataset.state = next
  clockAt = last = performance.now()

  if (next !== 'playing') {
    session.computer.stopThinking()
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }
  notice()
  invalidate()
}

function pause() {
  updateClock()
  if (session.state === 'playing') state('paused')
}

function handoff() {
  session.resetView()
  const match = session.match
  // Keep the user's pointer lock across automatic turns. Only a human
  // decision or a result needs the mouse back over the menu.
  if (match?.options.computer && (match.active || match.computerTurn)) {
    if (session.state === 'playing') state('playing')
    else play()
    return
  }
  focusTurn = true
  state('handoff')
}

function unlocked(error: unknown) {
  console.warn('Mouse lock unavailable; using window-relative movement', error)
  fallback = true
  notice()
}

function play() {
  if (!view || context?.isContextLost() || modalOpen() || session.state === 'playing') return
  if (session.match && !session.match.active && !session.match.computerTurn) return

  computerError = false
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
  if (session.match || session.game.rolling) return
  session.free = session.note = null

  if (session.state === 'edit') play()
  else state('edit')
}

function openPanel(dialog: HTMLDialogElement) {
  pause()
  dialog.showModal()
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await enterFullscreen(document.documentElement, keyboard)
  } catch (error) {
    if (!(error instanceof DOMException || error instanceof TypeError)) throw error
    console.warn('Could not change Cue Club full screen mode', error)
    notice(words[language].screenError)
  }
}

function reset(undo = false) {
  if (session.match) {
    if (!undo) confirmAction('restartMatch')
    return
  }
  session.reset(undo)
  invalidate()
}

function newMatch(match: Match) {
  session.resetView()
  session.top = false
  session.match = match
  play()
}

function safety() {
  if (session.match?.discipline !== 'eight' || session.match.computerTurn || session.free || session.gesture !== 'aim') return
  session.note = null
  session.match.toggleSafety()
  invalidate()
}

function pushOut() {
  const { match } = session
  if (match?.discipline !== 'nine' || match.computerTurn || match.rolling || session.free || session.gesture !== 'aim') return
  session.note = match.pushOut ? null : 'noPush'
  match.togglePushOut()
  invalidate()
}

function confirmAction(action: 'concede' | 'restartMatch' | 'leaveMatch') {
  pause()
  const match = session.match
  if (!match) return

  const t = words[language]
  const frame = action === 'concede' && match.frame
  document.getElementById('confirmTitle')!.textContent = frame ? t.concedeFrame : t[action]
  document.getElementById('confirmText')!.textContent = action === 'concede'
    ? frame ? t.concedeFrameHelp : t.concedeHelp
    : t.discardHelp
  button('confirm').onclick = () => {
    confirmation.close()
    if (action === 'restartMatch') newMatch(new Match(match.options))
    else if (action === 'concede') {
      match.concede()
      handoff()
    } else showPractice()
  }
  confirmation.showModal()
}

function showPractice() {
  session.match = null
  session.resetView()
  session.top = false
  state(session.practice.shots ? 'paused' : 'ready')
}

function overhead() {
  session.cancel()
  session.free = null
  if (session.match?.computerTurn) session.spectatorTop = !session.spectatorTop
  else session.top = !session.top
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

// A tap or C latches the picker so trackpads never need a button chord.
function toggleCall() {
  if (session.gesture === 'call') session.finish('call')
  else session.begin('call')
  if (session.gesture === 'call') placeCursor()
}

canvas.addEventListener('contextmenu', event => event.preventDefault())
canvas.addEventListener('click', () => {
  if (session.state === 'ready' || session.state === 'paused') play()
})

// Mouse events report each button in a chord; pointerdown only reports the first.
canvas.addEventListener('mousedown', event => {
  if (!view || modalOpen()) return
  if (session.state === 'edit') {
    const point = session.pointAt(view, event.clientX, event.clientY)
    const id = session.pick(point)
    session.note = null

    if (event.button === 2) {
      session.cancel()
      if (id) session.practice.remove(id)
    } else if (event.button === 0) {
      if (session.selected !== null) session.drop()
      else if (id !== null) {
        session.selected = id
        dragging = true
      }
    }
  } else if (session.state === 'playing') {
    if (event.button === 2) {
      toggleCall()
    } else if (event.button === 0) {
      if (session.gesture === 'call') {
        const point = document.pointerLockElement === canvas
          ? view.unproject(session.cursor.x, session.cursor.y)
          : session.pointAt(view, event.clientX, event.clientY)
        session.nominate(point)
      } else session.begin('zoom')
    }
  }

  invalidate()
})

window.addEventListener('mouseup', event => {
  if (dragging && event.button === 0) {
    session.drop()
    dragging = false
  } else if (event.button === 0) session.finish('zoom')

  invalidate()
})

window.addEventListener('mousemove', event => {
  if (!view || modalOpen()) return

  if (session.state === 'edit') {
    if (session.selected === null) return
    session.pointAt(view, event.clientX, event.clientY)
  } else if (session.state === 'playing') {
    const { movementX: dx, movementY: dy } = event
    session.fine = event.shiftKey

    if (session.gesture === 'call' || session.gesture === 'move') {
      if (document.pointerLockElement === canvas || session.gesture === 'move') {
        session.pointAt(view, session.cursor.x + dx, session.cursor.y + dy)
      } else session.pointAt(view, event.clientX, event.clientY)
    } else {
      if (session.gesture === 'stroke') {
        updateClock()
        if (session.state !== 'playing') return
      }
      const rolling = session.game.rolling
      session.move(dx, dy, event.timeStamp)
      if (!rolling && session.game.rolling) last = performance.now()
    }
  } else return

  invalidate()
})

const gestures: Record<string, Gesture> = { KeyS: 'stroke', KeyE: 'spin', KeyQ: 'elevate', KeyV: 'pan', KeyM: 'move' }

window.addEventListener('keydown', event => {
  if (!view || modalOpen() || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
  const code = event.code
  if (code === 'Escape' && document.fullscreenElement) event.preventDefault()
  if (event.repeat) return

  if (code === 'KeyH') openPanel(guide)
  else if (code === 'KeyO') openPanel(settings)
  else if (code === 'Escape') {
    if (session.state === 'edit') state('ready')
    else if (session.state === 'playing') pause()
    else if (document.fullscreenElement) void toggleFullscreen()
  } else if (code === 'KeyB') edit()
  else if (code === 'KeyR') reset()
  else if (code === 'KeyZ') reset(true)
  else if (code === 'KeyT' && session.state !== 'edit') overhead()
  else if (code === 'Enter' && !(event.target instanceof Element && event.target.closest('button, a'))) play()
  else if (session.state === 'playing') {
    if (code === 'Space' && event.target === canvas) {
      event.preventDefault()
      return pause()
    }

    session.fine = event.shiftKey
    if (code === 'KeyF') safety()
    if (code === 'KeyP') pushOut()
    if (code === 'KeyC') toggleCall()
    if (session.match?.frame && /^(Digit|Numpad)[02-7]$/.test(code)) {
      const value = Number(code.at(-1))
      session.selectColour(value ? 14 + value : null)
    }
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
    if (session.state !== 'edit' || !session.practice.balls[i + 1]) return

    session.cancel()
    session.note = null
    // One red button replenishes the next missing red, not 15 identical controls.
    const red = session.practice.table.snooker && i === 0
    session.selected = red ? session.practice.balls.find(b => b.id > 0 && b.id <= 15 && b.pocket !== null)?.id ?? 1 : i + 1
    invalidate()
  })
}

function clearTable() {
  if (session.state !== 'edit') return
  reset()
  for (const b of session.practice.balls.slice(1)) session.practice.remove(b.id)
}

button('straight').addEventListener('click', () => {
  if (session.state !== 'edit') return
  reset()
  session.practice.straight()
})

button('save').addEventListener('click', () => {
  if (session.state !== 'edit') return
  profile[layoutKey()] = session.practice.balls.map(({ x, z, pocket }) => pocket === null ? { x, z } : null)
  save()
  if (!storageError) session.note = 'saved'
  notice()
  invalidate()
})

button('load').addEventListener('click', () => {
  const layout = profile[layoutKey()]
  if (session.state !== 'edit' || !layout) return
  clearTable()
  layout.forEach((point, i) => {
    if (point) session.practice.place(i, point)
  })
  session.note = 'loaded'
})

for (const discipline of ['eight', 'nine', 'snooker'] as const) {
  button(discipline).addEventListener('click', () => {
    if (session.match || discipline === profile.discipline) return

    profile.discipline = discipline
    save()
    showPractice()
  })
}

button('enter').addEventListener('click', play)
button('help').addEventListener('click', () => openPanel(guide))
button('settings').addEventListener('click', () => openPanel(settings))
button('top').addEventListener('click', overhead)
button('edit').addEventListener('click', edit)
button('done').addEventListener('click', edit)
button('empty').addEventListener('click', clearTable)
button('undo').addEventListener('click', () => reset(true))
button('reset').addEventListener('click', () => reset())
button('safety').addEventListener('click', safety)
button('pushOut').addEventListener('click', pushOut)

const computerOptions = document.getElementById('computerOptions')!
const fastTurns = document.querySelector<HTMLInputElement>('#fastTurns')!

function openSetup(computer: boolean) {
  const t = words[language]
  const discipline = session.practice.discipline
  const game = discipline === 'snooker' ? t.snooker : discipline === 'nine' ? t.nineBall : t.eightBall
  document.getElementById('setupTitle')!.textContent = `${game} · ${computer ? t.computer : t.versus}`
  document.getElementById('setupHelp')!.textContent = computer ? t.computerHelp : t.setupHelp
  document.getElementById('firstName')!.textContent = computer ? t.yourName : t.one
  document.getElementById('otherName')!.hidden = computer
  computerOptions.hidden = !computer
  const opener = document.querySelector<HTMLSelectElement>('#opener')!
  opener.options[0]!.text = computer ? t.you : t.one
  opener.options[1]!.text = computer ? t.ai : t.two
  setup.showModal()
}

button('versus').addEventListener('click', () => openSetup(false))
button('computer').addEventListener('click', () => openSetup(true))
button('cancelSetup').addEventListener('click', () => setup.close())
button('cancelConfirm').addEventListener('click', () => confirmation.close())
setup.querySelector('form')!.addEventListener('submit', event => {
  event.preventDefault()
  const value = (id: string) => setup.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!.value.trim()
  const options: MatchOptions = {
    discipline: profile.discipline,
    names: [value('name0'), computerOptions.hidden ? value('name1') : ''],
    opener: value('opener') === '1' ? 1 : 0,
    raceTo: Number(value('raceTo')),
    seconds: Number(value('seconds')),
  }
  if (!computerOptions.hidden) {
    const selected = value('difficulty')
    const difficulty = difficulties.find(level => level === selected)
    if (!difficulty) throw new Error('Unknown computer difficulty')
    options.computer = { difficulty, fast: fastTurns.checked }
  }

  setup.close()
  newMatch(new Match(options))
})

for (const choice of ['accept', 'spot', 'takeBreak', 'giveBreak', 'passBack', 'replace'] satisfies MatchChoice[]) {
  button(choice).addEventListener('click', () => {
    if (!session.match || session.match.computerTurn) return
    session.match.choose(choice)
    if (choice === 'giveBreak' || choice === 'passBack' || choice === 'replace') return handoff()
    session.resetView()
    play()
  })
}

button('concede').addEventListener('click', () => confirmAction('concede'))
button('leaveMatch').addEventListener('click', () => {
  if (session.match?.finished) showPractice()
  else confirmAction('leaveMatch')
})
button('nextRack').addEventListener('click', () => {
  session.match!.nextRack()
  session.resetView()
  session.top = false
  play()
})
button('rematch').addEventListener('click', () => newMatch(new Match(session.match!.options)))

button('sound').addEventListener('click', () => {
  profile.sound = !profile.sound
  enableSound(profile.sound)
  save()
  notice()
  invalidate()
})

const fullscreen = button('fullscreen')
fullscreen.hidden = !document.fullscreenEnabled
fullscreen.addEventListener('click', toggleFullscreen)

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) {
    keyboard?.unlock?.()
    // Some browsers reserve Escape and never deliver its keydown to the game.
    pause()
  }
  notice()
  invalidate()
})

for (const key of ['sensitivity', 'power', 'spinStrength', 'cueDots', 'aimGuide', 'invert', 'follow'] as const) {
  const field = document.querySelector<HTMLInputElement>(`#${key}`)!
  const checkbox = key === 'cueDots' || key === 'aimGuide' || key === 'invert' || key === 'follow'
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
    if (key === 'spinStrength' && session.match?.computerTurn) session.computer.reset()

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
