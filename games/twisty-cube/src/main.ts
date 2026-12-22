import { preferredLanguage, rememberGame, setLanguage } from '@tatogames/platform'

import { id, title } from '../game.json'
import { Cube, faceMove, faces, inverse, scramble, sizes, type Face, type Move } from './cube.ts'
import { bindDrag } from './render/drag.ts'
import { words } from './ui/locale.ts'
import { newRound, profile, save, storageError } from './profile.ts'
import { play } from './sound.ts'
import { CubeView, palette } from './render/view.ts'

const canvas = document.querySelector('canvas')!
const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
const help = document.querySelector('dialog')!
const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!
const languages = document.querySelectorAll<HTMLButtonElement>('.languages button')
const time = document.getElementById('time')!
const result = document.getElementById('result')!

let language = preferredLanguage()
let languageError = false

let round = profile.rounds[profile.size]
let cube = new Cube(profile.size, [...round.setup, ...round.moves])
let record = false

let started: number | undefined
let timer: number

function format(ms: number) {
  const pad = (n: number) => String(n).padStart(2, '0')
  const seconds = Math.floor(ms / 1000)
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}.${Math.floor(ms / 100) % 10}`
}

function elapsed() {
  return started === undefined ? round.elapsed : performance.now() - started
}

function showTime() {
  time.textContent = format(elapsed())
}

function pause() {
  if (started === undefined) return

  round.elapsed = elapsed()
  started = undefined
  clearInterval(timer)
  showTime()
}

function resume() {
  if (started !== undefined || !round.moves.length || cube.solved || document.hidden ||
    help.open || !context || context.isContextLost()) return

  started = performance.now() - round.elapsed
  timer = window.setInterval(showTime, 100)
}

function showStatus() {
  const t = words[language]
  document.getElementById('notice')!.textContent = storageError || languageError ? t.storage : ''

  const error = document.getElementById('error')!
  error.hidden = !!context && !context.isContextLost()
  error.textContent = context ? t.lost : t.webgl

  result.hidden = !round.moves.length || !cube.solved
  result.textContent = record ? t.record : t.solved

  const sound = button('#sound')
  sound.title = profile.sound ? t.mute : t.unmute
  sound.setAttribute('aria-label', sound.title)
  sound.setAttribute('aria-pressed', String(profile.sound))
}

function localize() {
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  document.title = title[language]
  document.querySelector('h1 span')!.textContent = title[language]

  for (const [key, text] of Object.entries(words[language])) {
    for (const element of document.querySelectorAll(`[data-text="${key}"]`)) element.textContent = text

    for (const element of document.querySelectorAll(`[data-label="${key}"]`)) {
      element.setAttribute('aria-label', text)
      if (element.matches('a, button')) element.setAttribute('title', text)
    }
  }

  for (const choice of languages) choice.setAttribute('aria-pressed', String(choice.lang.startsWith(language)))
  showStatus()
}

function start(view: CubeView) {
  let reverse = false
  let inner = false
  let shiftHeld = false
  let twoHeld = false

  const cancelDrag = bindDrag(canvas, view, turn)

  function modifiers() {
    button('#reverse').setAttribute('aria-pressed', String(reverse || shiftHeld))
    button('#inner').disabled = profile.size === 2
    button('#inner').setAttribute('aria-pressed', String(profile.size > 2 && (inner || twoHeld)))
  }

  function update() {
    for (const size of sizes) {
      button(`[data-size="${size}"]`).setAttribute('aria-pressed', String(size === profile.size))
    }

    button('#undo').disabled = !round.moves.length
    document.getElementById('moves')!.textContent = String(round.moves.length)
    document.getElementById('best')!.textContent = round.best === null ? '--:--.-' : format(round.best)
    showTime()
    modifiers()
    showStatus()
    resume()
  }

  function turn(move: Move, angle = 0, undo = false) {
    cancelDrag()
    cube.turn(move)

    if (undo) round.moves.pop()
    else round.moves.push(move)

    const solved = cube.solved && round.moves.length > 0
    if (!round.moves.length || solved) pause()
    round.elapsed = round.moves.length ? elapsed() : 0

    // Practice turns on a fresh cube are not eligible for timed records.
    record = solved && round.setup.length > 0 && round.elapsed > 0 &&
      (round.best === null || round.elapsed < round.best)
    if (record) round.best = round.elapsed

    view.animate(move, angle)
    save()
    update()
    if (profile.sound) play(solved)
  }

  function undo() {
    const last = round.moves.at(-1)
    if (last) turn(inverse(last), 0, true)
  }

  function load() {
    cancelDrag()
    record = reverse = inner = false
    round = profile.rounds[profile.size]
    cube = new Cube(profile.size, [...round.setup, ...round.moves])

    view.load(cube)
    save()
    update()
  }

  function restart(shuffle: boolean) {
    pause()

    const fresh = newRound(round.best)
    if (shuffle) fresh.setup = scramble(profile.size)
    profile.rounds[profile.size] = fresh
    load()

    const last = fresh.setup.at(-1)

    if (last) view.animate(last)
    else view.home()

    if (profile.sound) play()
  }

  function faceTurn(face: Face) {
    turn(faceMove(profile.size, face, reverse || shiftHeld, inner || twoHeld))
  }

  function resetView() {
    cancelDrag()
    view.home()
  }

  for (const size of sizes) {
    button(`[data-size="${size}"]`).addEventListener('click', () => {
      if (size === profile.size) return

      pause()
      profile.size = size
      load()
      view.home()
    })
  }

  for (const face of faces) {
    const key = document.createElement('button')
    key.dataset.face = face
    key.style.setProperty('--color', palette[face])
    key.setAttribute('aria-keyshortcuts', face)
    key.innerHTML = `<kbd>${face}</kbd><span data-text="${face}"></span>`
    key.addEventListener('click', () => faceTurn(face))
    document.getElementById('faces')!.append(key)
  }

  button('#reverse').addEventListener('click', () => { reverse = !reverse; modifiers() })
  button('#inner').addEventListener('click', () => { inner = !inner; modifiers() })
  button('#shuffle').addEventListener('click', () => restart(true))
  button('#reset').addEventListener('click', () => restart(false))
  button('#undo').addEventListener('click', undo)
  button('#home').addEventListener('click', resetView)

  const arrows: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  }

  window.addEventListener('keydown', event => {
    if (help.open || context?.isContextLost() || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return

    const code = event.code
    const arrow = arrows[code]

    if (arrow) {
      event.preventDefault()
      cancelDrag()
      view.orbit(arrow[0] * Math.PI / 12, arrow[1] * Math.PI / 12)
      return
    }

    if (event.repeat) return

    shiftHeld = event.shiftKey
    if (code === 'Digit2' || code === 'Numpad2') twoHeld = true

    const face = faces.find(side => code === `Key${side}`)

    if (face) {
      button(`[data-face="${face}"]`).classList.add('pressed')
      faceTurn(face)
    } else if (code === 'KeyZ') undo()
    else if (code === 'KeyV') resetView()
    else if (code === 'Escape') {
      cancelDrag()
      reverse = inner = false
    }

    modifiers()
  })

  window.addEventListener('keyup', event => {
    shiftHeld = event.shiftKey
    if (event.code === 'Digit2' || event.code === 'Numpad2') twoHeld = false

    const face = faces.find(side => event.code === `Key${side}`)
    if (face) button(`[data-face="${face}"]`).classList.remove('pressed')
    modifiers()
  })

  window.addEventListener('blur', () => {
    shiftHeld = twoHeld = false
    for (const key of document.querySelectorAll('.pressed')) key.classList.remove('pressed')
    modifiers()
  })

  function suspend() {
    cancelDrag()
    pause()
    save()
    showStatus()
  }

  window.addEventListener('pagehide', suspend)
  window.addEventListener('pageshow', resume)
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resume())
  canvas.addEventListener('webglcontextlost', suspend)
  canvas.addEventListener('webglcontextrestored', () => { showStatus(); resume() })
  update()
}

if (context) start(new CubeView(canvas, context, cube))
else {
  for (const control of document.querySelectorAll<HTMLButtonElement>('.sizes button, .pad button, .actions button')) {
    control.disabled = true
  }
}

for (const choice of languages) {
  choice.addEventListener('click', () => {
    language = choice.lang === 'en' ? 'en' : 'zh'
    languageError = !setLanguage(language)
    localize()
  })
}

button('#help').addEventListener('click', () => {
  pause()
  help.showModal()
})

help.addEventListener('close', resume)

button('#sound').addEventListener('click', () => {
  profile.sound = !profile.sound
  save()
  showStatus()
  if (profile.sound) play()
})

localize()
rememberGame(id)
