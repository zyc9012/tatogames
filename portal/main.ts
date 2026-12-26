import { preferredLanguage, recentGames, setLanguage, type Language } from '@tatogames/platform'

import type { Game } from '../scripts/catalog.ts'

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
    inputs: { keyboard: 'Keyboard', touch: 'Touch', mouse: 'Mouse', gamepad: 'Gamepad' },
  },
  zh: {
    all: '全部游戏', recent: '最近游玩', filter: '全部分类', play: '开始游戏',
    empty: '还没有游玩记录，玩过的游戏会出现在这里。', noMatch: '当前分类下暂无游戏。',

    storage: '无法保存语言偏好。',
    genres: { arcade: '街机', action: '动作', casual: '休闲', puzzle: '益智', strategy: '策略' },
    inputs: { keyboard: '键盘', touch: '触屏', mouse: '鼠标', gamepad: '手柄' },
  },
}

const controlIcons = {
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15.2h8"/>',
  touch: '<path d="M6.8 8.3A5.7 5.7 0 1 1 18 7.1M9.8 14V7.5a1.8 1.8 0 0 1 3.6 0v4.2l4.6 1a2.9 2.9 0 0 1 2 3.2l-.7 4a2.3 2.3 0 0 1-2.2 2H11c-1.5 0-2-.6-3.1-2L4 14.6a1.7 1.7 0 0 1 2.6-2.2L9.8 15Z"/>',
  mouse: '<rect x="5.4" y="2" width="13.2" height="20" rx="6.6"/><path d="M12 6v4"/>',
  gamepad: '<path d="M7.5 6.500h9a5 5 0 0 1 4.900 4l1 5a2.700 2.700 0 0 1-4.700 2.200L15.500 15h-7l-2.200 2.700A2.700 2.700 0 0 1 1.600 15.500l1-5a5 5 0 0 1 4.900-4ZM8 9.200v3.600M6.200 11h3.600M15 12.300h.2M17.300 9.900h.2"/>',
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
  row.querySelector('img')!.src = link.href + game.icon
  row.querySelector('.category')!.textContent = t.genres[game.category]
  row.querySelector('h2')!.textContent = game.title[language]
  row.querySelector('p')!.textContent = game.description[language]
  row.querySelector('.play title')!.textContent = t.play

  row.querySelector('.controls')!.innerHTML = game.controls.map(control =>
    `<span><svg aria-hidden="true" viewBox="0 0 24 24">${controlIcons[control]}</svg><span>${t.inputs[control]}</span></span>`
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
