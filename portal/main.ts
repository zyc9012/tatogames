import { preferredLanguage, recentGames, setLanguage, type Language } from '@tatogames/platform'

import type { Game } from '../scripts/catalog.ts'
import { drawLandscape } from './landscape.ts'

// Vite injects the validated metadata, never a game's entry module.
declare const __GAMES__: Game[]
const games = __GAMES__
const catalog = new Map(games.map(game => [game.id, game]))
const categories = [...new Set(games.map(game => game.category))]

const labels = {
  en: {
    all: 'All games', recent: 'Recently played', filter: 'All genres', play: 'Play now',
    empty: 'Games you open will appear here.', noMatch: 'No games in this selection.',

    storage: 'Your language preference could not be saved.',
    genres: { arcade: 'Arcade', action: 'Action', casual: 'Casual', puzzle: 'Puzzle', strategy: 'Strategy' },
    inputs: { keyboard: 'Keyboard', touch: 'Touch', mouse: 'Mouse' },
  },
  zh: {
    all: '全部游戏', recent: '最近游玩', filter: '全部分类', play: '开始游戏',
    empty: '还没有游玩记录，玩过的游戏会出现在这里。', noMatch: '当前分类下暂无游戏。',

    storage: '无法保存语言偏好。',
    genres: { arcade: '街机', action: '动作', casual: '休闲', puzzle: '益智', strategy: '策略' },
    inputs: { keyboard: '键盘', touch: '触屏', mouse: '鼠标' },
  },
}

const controlIcons = {
  keyboard: 'M0 3h20v14H0zM2 5v2h2V5zm4 0v2h2V5zm4 0v2h2V5zm4 0v2h4V5zM2 9v2h3V9zm5 0v2h2V9zm4 0v2h2V9zm4 0v2h3V9zM4 13v2h12v-2z',
  touch: 'M8 0h3v9h2V7h2v2h2v1h2v6h-2v4H7v-2H5v-2H3v-2H1v-3h3v1h2v1h2z',
  mouse: 'M7 0h6v2h3v3h1v10h-1v2h-2v2H6v-2H4v-2H3V5h1V2h3zm2 3v5h2V3z',
}

const library = document.querySelector<HTMLElement>('#library')!
const template = document.querySelector<HTMLTemplateElement>('#card')!
const languages = document.querySelectorAll<HTMLButtonElement>('[data-language]')
const all = document.querySelector<HTMLButtonElement>('#all')!
const recent = document.querySelector<HTMLButtonElement>('#recent')!
const filter = document.querySelector('select')!
const empty = document.querySelector<HTMLElement>('.empty')!
const reset = empty.querySelector('button')!
const notice = document.querySelector<HTMLElement>('#notice')!

let language = preferredLanguage()
let showRecent = false

function card(game: Game) {
  const t = labels[language]
  const row = document.importNode(template.content, true)
  const link = row.querySelector('a')!

  link.href = `./games/${game.id}/`
  row.querySelector('img')!.src = link.href + game.cover
  row.querySelector('.category')!.textContent = t.genres[game.category]
  row.querySelector('h2')!.textContent = game.title[language]
  row.querySelector('p')!.textContent = game.description[language]
  row.querySelector('.play span')!.textContent = t.play

  row.querySelector('.controls')!.innerHTML = game.controls.map(control =>
    `<span><svg aria-hidden="true" viewBox="0 0 20 20"><path fill-rule="evenodd" d="${controlIcons[control]}"/></svg>${t.inputs[control]}</span>`
  ).join('')

  return row
}

function renderGames() {
  const t = labels[language]
  all.setAttribute('aria-pressed', String(!showRecent))
  recent.setAttribute('aria-pressed', String(showRecent))
  document.querySelector('.filter span')!.textContent = filter.selectedOptions[0]!.text

  const source = showRecent ? recentGames().flatMap(id => catalog.get(id) ?? []) : games
  const matches = source.filter(game => !filter.value || game.category === filter.value)

  library.replaceChildren(...matches.map(card))

  empty.hidden = matches.length > 0
  empty.querySelector('p')!.textContent = showRecent && !source.length ? t.empty : t.noMatch
  reset.textContent = t.all
  reset.hidden = !games.length
}

function render() {
  const t = labels[language]
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'

  for (const button of languages) {
    button.setAttribute('aria-pressed', String(button.dataset.language === language))
  }

  all.querySelector('span')!.textContent = t.all
  recent.querySelector('span')!.textContent = t.recent

  const selected = filter.value
  filter.replaceChildren(new Option(t.filter, ''), ...categories.map(c => new Option(t.genres[c], c)))
  filter.value = selected
  filter.setAttribute('aria-label', t.filter)
  renderGames()
}

function chooseLanguage(next: Language) {
  language = next
  notice.textContent = setLanguage(language) ? '' : labels[language].storage
  render()
}

for (const button of languages) {
  button.addEventListener('click', () => chooseLanguage(button.lang === 'en' ? 'en' : 'zh'))
}

all.addEventListener('click', () => { showRecent = false; renderGames() })
recent.addEventListener('click', () => { showRecent = true; renderGames() })
filter.addEventListener('change', renderGames)

reset.addEventListener('click', () => {
  filter.value = ''
  all.click()
  all.focus()
})

// Browser Back can restore the lobby without re-executing this module.
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    language = preferredLanguage(language)
    render()
  }
})

render()
drawLandscape(document.querySelector<HTMLCanvasElement>('#landscape')!)
