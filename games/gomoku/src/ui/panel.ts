import type { Language } from '@tatogames/platform'

import { title } from '../../game.json'
import type { Profile } from '../profile.ts'
import { coordinate } from './board.ts'
import { words, type Text } from './locale.ts'

export const element = (id: string) => document.getElementById(id)!
export const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!
export const languages = document.querySelectorAll<HTMLButtonElement>('.languages button')

export function localize(language: Language) {
  document.title = title[language]
  document.querySelector('h1')!.textContent = title[language]
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  for (const choice of languages) choice.setAttribute('aria-pressed', String(choice.lang.startsWith(language)))

  for (const [key, value] of Object.entries(words[language])) {
    for (const item of document.querySelectorAll(`[data-text="${key}"]`)) item.textContent = value
    for (const item of document.querySelectorAll(`[data-label="${key}"]`)) {
      item.setAttribute('aria-label', value)
      if (item.matches('a, button')) item.setAttribute('title', value)
    }
  }
}

function showTurn({ match }: Profile, t: Text, computerError: boolean) {
  const { game, settings, computerTurn } = match
  const { moves, result, turn } = game
  const stone = result ? result.winner : turn
  const color = stone === 1 ? t.black : t.white
  const player = stone === 1 ? t.first : t.second
  const local = settings.mode === 'local'
  const latest = moves.at(-1)

  let status = t.yourTurn
  let detail = local ? player : moves.length ? color : t.blackFirst
  if (result) {
    if (stone === 0) {
      status = t.draw
      detail = t.full
    } else if (local) status = stone === 1 ? t.blackWins : t.whiteWins
    else status = stone === settings.human ? t.youWin : t.aiWins
  } else if (local) status = turn === 1 ? t.blackTurn : t.whiteTurn
  else if (computerTurn) status = computerError ? t.failed : t.thinking

  element('turn').classList.toggle('thinking', computerTurn && !computerError)
  element('turn').classList.toggle('finished', !!result)
  element('stone').dataset.stone = String(stone)
  element('status').textContent = status
  element('detail').textContent = detail
  element('retry').hidden = !computerError
  element('count').textContent = String(moves.length)
  element('last').textContent = latest === undefined ? '—' : coordinate(latest)
}

export function panel(profile: Profile, t: Text, computerError: boolean) {
  const { game, settings, canUndo } = profile.match
  showTurn(profile, t, computerError)
  for (const [key, value] of Object.entries(settings)) {
    for (const choice of document.querySelectorAll<HTMLButtonElement>(`button[data-${key}]`)) {
      choice.setAttribute('aria-pressed', String(choice.dataset[key] === String(value)))
    }
  }

  element('computer-options').hidden = settings.mode === 'local'
  element('players').hidden = settings.mode === 'computer'
  element('goal').textContent = settings.rule === 'exact' ? t.exactGoal : t.freeGoal
  button('#undo').disabled = !canUndo
  button('#numbers').setAttribute('aria-pressed', String(profile.numbers))
  button('#restart').querySelector('span')!.textContent = game.result ? t.again : t.restart
  const sound = button('#sound')
  sound.title = profile.sound ? t.mute : t.unmute
  sound.setAttribute('aria-label', sound.title)
  sound.setAttribute('aria-pressed', String(profile.sound))
}
