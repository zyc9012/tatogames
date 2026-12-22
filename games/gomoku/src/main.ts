import { preferredLanguage, rememberGame, setLanguage } from '@tatogames/platform'

import { id } from '../game.json'
import { Opponent } from './ai/opponent.ts'
import type { Move } from './gameplay/board.ts'
import { Match, type Settings } from './gameplay/match.ts'
import { load, save, storageError } from './profile.ts'
import { play, unlock } from './sound.ts'
import { BoardView } from './ui/board.ts'
import { words } from './ui/locale.ts'
import { button, element, languages, localize, panel } from './ui/panel.ts'

const guide = document.querySelector<HTMLDialogElement>('#guide')!
const confirm = document.querySelector<HTMLDialogElement>('#confirm')!
const profile = load()
const opponent = new Opponent()
const board = new BoardView(place)

let language = preferredLanguage()
let languageError = false
let soundError = false
let computerError = false
let pending: Settings | null = null

function notice() {
  const t = words[language]
  element('notice').textContent = storageError ? t[storageError] : languageError ? t.languageError : soundError ? t.soundError : ''
}

function enableSound() {
  if (profile.sound) unlock(() => {
    soundError = true
    notice()
  })
}

function render(placed = false) {
  const t = words[language]
  const { game, computerTurn } = profile.match
  board.render(game, t, !computerTurn && !game.result, profile.numbers, placed)
  panel(profile, t, computerError)
  notice()
}

function think() {
  if (document.hidden || guide.open || confirm.open || computerError || !profile.match.computerTurn) return
  opponent.think(profile.match, commitMove, error => {
    console.warn('Gomoku computer turn failed', error)
    computerError = true
    panel(profile, words[language], computerError)
  })
}

function commitMove(move: Move) {
  const { game } = profile.match
  game.play(move)
  if (profile.sound) play(move.stone, !!game.result?.winner)
  save(profile)
  render(true)
  think()
}

function place(at: number) {
  const { game, computerTurn } = profile.match
  if (game.result || computerTurn || guide.open || confirm.open) return
  if (game.board[at]) {
    element('detail').textContent = words[language].occupied
    return
  }

  enableSound()
  commitMove({ at, stone: game.turn, ply: game.moves.length })
}

function updateMatch(match: Match) {
  opponent.stop()
  computerError = false
  profile.match = match
  enableSound()
  save(profile)
  render()
  think()
}

function restart(options: Settings) {
  const { match } = profile
  if (match.canUndo && !match.game.result) {
    opponent.stop()
    board.cancel()
    pending = options
    const t = words[language]
    element('confirm-title').textContent = options === match.settings ? t.restartTitle : t.changeTitle
    confirm.showModal()
  } else updateMatch(new Match(options))
}

function choices<K extends keyof Settings>(key: K, values: Settings[K][]) {
  for (const value of values) {
    button(`[data-${key}="${value}"]`).addEventListener('click', () => {
      const { settings, game } = profile.match
      if (settings[key] === value) return
      const next = { ...settings, [key]: value }
      if (key === 'level') updateMatch(new Match(next, game.moves))
      else restart(next)
    })
  }
}

choices('mode', ['computer', 'local'])
choices('human', [1, 2])
choices('rule', ['freestyle', 'exact'])
choices('level', ['easy', 'normal', 'hard'])

button('#confirm [value="start"]').addEventListener('click', () => {
  if (pending) updateMatch(new Match(pending))
})
confirm.addEventListener('close', () => {
  pending = null
  think()
})

function undo() {
  if (!profile.match.canUndo) return
  profile.match.undo()
  updateMatch(profile.match)
}

button('#restart').addEventListener('click', () => restart(profile.match.settings))
button('#undo').addEventListener('click', undo)
button('#retry').addEventListener('click', () => {
  computerError = false
  panel(profile, words[language], computerError)
  think()
})
button('#sound').addEventListener('click', () => {
  profile.sound = !profile.sound
  soundError = false
  enableSound()
  save(profile)
  render()
})
button('#numbers').addEventListener('click', () => {
  profile.numbers = !profile.numbers
  save(profile)
  render()
})

for (const choice of languages) {
  choice.addEventListener('click', () => {
    language = choice.lang === 'en' ? 'en' : 'zh'
    languageError = !setLanguage(language)
    localize(language)
    render()
  })
}

function suspend() {
  board.cancel()
  opponent.stop()
}

button('#help').addEventListener('click', () => {
  suspend()
  guide.showModal()
})
guide.addEventListener('close', think)
window.addEventListener('keydown', event => {
  if (guide.open || confirm.open || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.code === 'KeyZ') undo()
  if (event.code === 'Escape') board.cancel()
})
document.addEventListener('visibilitychange', () => document.hidden ? suspend() : think())
window.addEventListener('pagehide', suspend)
window.addEventListener('pageshow', think)

localize(language)
render()
think()

rememberGame(id)
