import { CANVAS, Game, Scale } from 'phaser'
import { rememberGame, setLanguage } from '@tatogames/platform'

import { id } from '../game.json'
import { drawRoute } from './art/ocean.ts'
import { Battle } from './scenes/battle.ts'
import { Harbor } from './scenes/harbor.ts'
import { words } from './ui/locale.ts'
import { profile, save, storageError } from './profile.ts'
import { HEIGHT, missions, seaIndex, seas, WIDTH } from './gameplay/rules.ts'
import { enableSound, play } from './sound.ts'
import { indicators, layout, type View } from './ui/layout.ts'
import './ui/style.css'

const ui = document.querySelector<HTMLElement>('#ui')!
const notice = document.querySelector<HTMLElement>('#notice')!
const harbor = new Harbor()
const battle = new Battle(updateHud, finish)

const game = new Game({
  type: CANVAS,
  parent: 'ocean',
  width: WIDTH,
  height: HEIGHT,
  pixelArt: true,
  backgroundColor: '#074687',
  banner: false,
  scale: { mode: Scale.NONE },
  // DOM controls and Web Audio stay available even when the battle scene is paused.
  audio: { noAudio: true },
  input: { keyboard: false, mouse: false, touch: false },
  physics: { default: 'arcade', arcade: { fps: 60, fixedStep: true } },
  scene: [harbor, battle],
})

let view: View = 'home'
let selectedSea = 0

const keys = new Set<string>()
const pointers = new Map<number, string>()

function syncInput() {
  const held = new Set(pointers.values())
  const left = keys.has('ArrowLeft') || keys.has('KeyA') || held.has('left')
  const right = keys.has('ArrowRight') || keys.has('KeyD') || held.has('right')
  battle.direction = Number(right) - Number(left)
}

function release() {
  keys.clear()
  pointers.clear()
  battle.dropRequested = false
  syncInput()
}

function updateHud() {
  // Replacing the whole overlay would release pointer capture on held touch controls.
  const hud = document.getElementById('indicators')
  if (hud) hud.innerHTML = indicators(battle)
}

function render(next: View) {
  release()
  view = next

  const t = words[profile.language]
  document.documentElement.lang = profile.language === 'zh' ? 'zh-CN' : 'en'
  document.title = t.title
  document.body.classList.toggle('combat', ['playing', 'paused', 'lost', 'won'].includes(view))

  ui.innerHTML = layout(next, battle, selectedSea)
  if (view === 'levels') drawRoute(ui.querySelector<HTMLCanvasElement>('.sea-route canvas')!, seas[selectedSea]!)
  notice.textContent = storageError ? t.unavailable : ''
}

function start(level: number) {
  if (!missions[level] || (level > 0 && !profile.stars[level - 1])) {
    throw new Error(`Level ${level + 1} is not available`)
  }

  if (game.scene.isActive('harbor')) game.scene.stop('harbor')
  if (game.scene.isActive('battle') || game.scene.isPaused('battle')) game.scene.stop('battle')

  game.scene.start('battle', { level })
  render('playing')
  play('start')
}

function menu(destination: 'home' | 'levels') {
  if (destination === 'levels') {
    // Home opens the next unfinished sea; the results screen stays on the sea just played.
    const next = profile.stars.indexOf(0)
    selectedSea = seaIndex(view === 'home' ? (next < 0 ? missions.length - 1 : next) : battle.level)
  }

  if (!game.scene.isActive('harbor')) {
    game.scene.stop('battle')
    game.scene.start('harbor')
  }

  render(destination)
}

function turnPage(direction: number) {
  const next = selectedSea + direction
  if (next < 0 || next >= seas.length) return

  selectedSea = next
  render('levels')
  play('click')
}

function pause() {
  if (view === 'playing' && !battle.ending) {
    game.scene.pause('battle')
    render('paused')
  } else if (view === 'paused') {
    game.scene.resume('battle')
    render('playing')
  }
}

function finish(won: boolean) {
  const { score, level } = battle
  profile.high = Math.max(profile.high, score.points)

  if (won) {
    profile.stars[level] = Math.max(profile.stars[level]!, score.stars.filter(Boolean).length)
  }

  save()
  render(won ? 'won' : 'lost')
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch (error) {
    if (!(error instanceof DOMException || error instanceof TypeError)) throw error
    console.warn('Could not change full screen', error)
    notice.textContent = words[profile.language].screenError
  }
}

ui.addEventListener('click', event => {
  const button = event.target instanceof Element && event.target.closest('button')
  if (!button || !button.dataset.action) return

  enableSound(profile.sound)

  const command = button.dataset.action

  switch (command) {
    case 'en':
    case 'zh':
      profile.language = command
      setLanguage(command)
      save()
      render(view)
      break

    case 'sound':
      profile.sound = !profile.sound
      enableSound(profile.sound)
      save()
      render(view)
      break

    case 'full': void fullscreen(); break
    case 'home': menu('home'); break
    case 'levels': menu('levels'); break
    case 'previous-sea': return turnPage(-1)
    case 'next-sea': return turnPage(1)
    case 'help': render('help'); break
    case 'pause': pause(); break
    case 'start': return start(Math.max(0, profile.stars.indexOf(0)))
    case 'retry': return start(battle.level)
    case 'next': return start(battle.level + 1)
    case 'level': return start(Number(button.dataset.index))
  }

  play('click')
})

window.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return

  const code = event.code

  if (view === 'levels' && (code === 'ArrowLeft' || code === 'ArrowRight')) {
    event.preventDefault()
    if (!event.repeat) turnPage(code === 'ArrowLeft' ? -1 : 1)
    return
  }

  if (view === 'playing' && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space'].includes(code)) {
    event.preventDefault()
    if (event.repeat) return

    if (code === 'Space') battle.dropRequested = true
    else keys.add(code)

    syncInput()
    return
  }

  if (event.repeat) return

  if (code === 'Escape' || code === 'KeyP') {
    if (view === 'playing' || view === 'paused') pause()
    else if (code === 'Escape' && view !== 'home') menu('home')
  } else if (code === 'KeyR' && (view === 'lost' || view === 'won' || view === 'paused')) {
    start(battle.level)
  } else if ((code === 'Enter' || code === 'Space') &&
    !(event.target instanceof HTMLElement && event.target.closest('button, a'))) {
    event.preventDefault()
    enableSound(profile.sound)

    if (view === 'home') start(Math.max(0, profile.stars.indexOf(0)))
    else if (view === 'paused') pause()
    else if (view === 'lost') start(battle.level)
    else if (view === 'won') {
      if (battle.level + 1 < missions.length) start(battle.level + 1)
      else menu('home')
    }
  }
})

window.addEventListener('keyup', event => {
  if (keys.delete(event.code)) syncInput()
})

ui.addEventListener('pointerdown', event => {
  const button = event.target instanceof Element && event.target.closest('button')
  if (!button || !button.dataset.press) return

  event.preventDefault()
  button.setPointerCapture(event.pointerId)

  if (button.dataset.press === 'drop') battle.dropRequested = true
  else pointers.set(event.pointerId, button.dataset.press)

  syncInput()
})

ui.addEventListener('lostpointercapture', event => {
  if (pointers.delete(event.pointerId)) syncInput()
})

window.addEventListener('blur', release)

document.addEventListener('visibilitychange', () => {
  if (document.hidden && view === 'playing') pause()
})

document.addEventListener('fullscreenchange', () => render(view))

let resizeTimer: number

window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer)

  resizeTimer = window.setTimeout(() => {
    if (game.scene.isActive('harbor')) harbor.scene.restart()
    else if (game.scene.isActive('battle') || game.scene.isPaused('battle')) battle.resize()
  }, 100)
})

render('home')
rememberGame(id)
