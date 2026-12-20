import type { Battle } from './battle.ts'
import { icon, type Icon } from './icons.ts'
import { words, type Text } from './locale.ts'
import { profile } from './profile.ts'
import { MAGAZINE, missions } from './rules.ts'
import { wordmark } from './wordmark.ts'

export type View = 'home' | 'levels' | 'help' | 'playing' | 'paused' | 'won' | 'lost'

const number = (n: number, width = 2) => String(n).padStart(width, '0')

function action(command: string, image: Icon, label: string, primary = false) {
  return `<button class="action${primary ? ' primary' : ''}" data-action="${command}">
    <span>${icon(image)}${label}</span></button>`
}

function tool(command: string, image: Icon, label: string) {
  return `<button data-action="${command}" title="${label}" aria-label="${label}" class="tool">${icon(image)}</button>`
}

function tools(t: Text, view: View) {
  const zh = profile.language === 'zh'
  const full = Boolean(document.fullscreenElement)

  return `<div class="tools">
    ${view !== 'playing' ? `<div class="languages">
      <button lang="zh-CN" aria-label="简体中文" aria-pressed="${zh}" data-action="zh">中文</button>
      <button lang="en" aria-label="English" aria-pressed="${!zh}" data-action="en">EN</button>
    </div>` : ''}
    ${tool('sound', profile.sound ? 'sound' : 'silent', profile.sound ? t.mute : t.unmute)}
    ${view === 'home' ? tool('help', 'help', t.help) : ''}
    ${document.fullscreenEnabled ? tool('full', full ? 'exit' : 'full', full ? t.exit : t.fullscreen) : ''}
    ${view === 'playing' ? tool('pause', 'pause', t.pause) : ''}
  </div>`
}

function keys(t: Text) {
  return `<div class="keys">
    <div><kbd>${icon('left')}</kbd><kbd>${icon('right')}</kbd>${t.move}</div>
    <div><kbd class="space">${profile.language === 'zh' ? '空格' : 'Space'}</kbd>${t.drop}</div>
    <div><kbd>P</kbd>${t.pause}</div>
  </div>`
}

function levels(t: Text) {
  return `<h2>${t.select}</h2>
    <div class="level-grid">${missions.map((_, i) => {
      const locked = i > 0 && profile.stars[i - 1] === 0
      const count = profile.stars[i]!

      return `<button class="level" data-action="level" data-index="${i}" ${locked ? 'disabled' : ''}>
        <b>${number(i + 1)}</b><span>${t.names[i]}</span>
        <span class="rating" aria-label="${locked ? t.locked : `${count}/3`}">
          ${locked ? icon('lock') : [1, 2, 3].map(n => `<i class="${n <= count ? 'earned' : ''}">${icon('star')}</i>`).join('')}
        </span></button>`
    }).join('')}</div>`
}

function help(t: Text) {
  const icons: Icon[] = ['target', 'danger', 'mine', 'star']

  return `<h2>${t.help}</h2>
    <div class="instructions">${t.instructions.map(([title, detail], i) =>
      `<div>${icon(icons[i]!)}<div><h3>${title}</h3><p>${detail}</p></div></div>`
    ).join('')}</div>
    ${keys(t)}<p class="mobile-tip">${t.touch}</p>`
}

function result(t: Text, battle: Battle, won: boolean) {
  const { score, level } = battle
  const last = level === missions.length - 1

  return `<p class="eyebrow">${number(level + 1)} &nbsp; ${t.names[level]}</p>
    <h2>${won ? last ? t.victory : t.win : t.lost}</h2>
    ${won ? `<div class="medals">${score.stars.map((earned, i) =>
      `<div class="${earned ? 'earned' : ''}">${icon('star')}<span>${t.stars[i]}</span></div>`
    ).join('')}</div>` : `<p>${battle.hitBySeeker ? t.seekerDefeat : t.defeat}</p>`}
    <div class="summary">
      <span>${t.score}<b>${score.points}</b></span>
      <span>${t.sunk}<b>${score.sunk}/${battle.mission.fleet.length}</b></span>
      <span>${t.accuracy}<b>${score.accuracy}%</b></span>
      <span>${t.combo}<b>×${score.bestCombo}</b></span>
    </div>
    <div class="actions">
      ${won && !last ? action('next', 'right', t.next, true) : action('retry', 'retry', t.retry, true)}
      ${action('levels', 'levels', t.select)}
    </div>
    <div class="links">
      ${won && !last ? `<button data-action="retry">${t.retry}</button>` : ''}
      <button data-action="home">${t.menu}</button>
    </div>`
}

export function indicators(battle: Battle) {
  const t = words[profile.language]
  const { level, score } = battle

  return `<div class="mission"><b>${number(level + 1)}</b><strong>${t.names[level]}</strong></div>
    <div class="stat"><small>${t.sunk}</small><b>${score.sunk}/${battle.mission.fleet.length}</b></div>
    <div class="stat points"><small>${t.score}</small><b>${number(score.points, 6)}</b>
      ${score.combo > 1 ? `<em>×${score.combo}</em>` : ''}</div>
    <div class="stat"><small>${t.ammo}</small>
      <div class="ammo" aria-label="${battle.ammo}/${MAGAZINE}">${Array.from({ length: MAGAZINE },
        (_, i) => `<i class="${i < battle.ammo ? 'earned' : ''}">${icon('bomb')}</i>`).join('')}</div>
    </div>`
}

export function layout(view: View, battle: Battle) {
  const t = words[profile.language]

  if (view === 'playing') {
    return `<header class="hud"><div id="indicators">${indicators(battle)}</div>${tools(t, view)}</header>
      <div class="tip">${t.tips[battle.level]}</div>
      <div class="touch">
        <button data-press="left" aria-label="${t.move} ←">${icon('left')}</button>
        <button data-press="right" aria-label="${t.move} →">${icon('right')}</button>
        <button data-press="drop" aria-label="${t.drop}">${icon('bomb')}</button>
      </div>`
  }

  const best = `<div class="best">${icon('trophy')}<div><small>${t.high}</small><b>${number(profile.high, 6)}</b></div></div>`
  const header = `<header>${best}${tools(t, view)}</header>`

  if (view === 'home') {
    const resume = profile.stars.indexOf(0) > 0

    return `${header}<h1 aria-label="${t.title}">${wordmark(profile.language)}</h1>
      <nav class="actions">
        ${action('start', 'play', resume ? t.continue : t.start, true)}
        ${action('levels', 'levels', t.select)}
      </nav>
      ${keys(t)}<button class="mobile-help" data-action="help">${icon('help')}${t.help}</button>`
  }

  let content: string

  if (view === 'help' || view === 'levels') {
    content = `${tool('home', 'close', t.back)}${view === 'help' ? help(t) : levels(t)}`
  } else if (view === 'paused') {
    content = `<h2>${t.paused}</h2><div class="actions">
      ${action('pause', 'play', t.resume, true)}
      ${action('retry', 'retry', t.retry)}
      ${action('home', 'home', t.menu)}
    </div>${keys(t)}`
  } else {
    content = result(t, battle, view === 'won')
  }

  return `<div class="overlay">${header}<div class="panel-wrap">
    <section class="panel ${view}" aria-label="${t.title}">${content}</section>
  </div></div>`
}
