import { preferredLanguage, rememberGame, setLanguage } from '@tatogames/platform'

import { id, title } from '../game.json'
import type { Level } from './ai/brain.ts'
import { profile, recordResult, save, storageError } from './profile.ts'
import { View } from './render/view.ts'
import { Match, plans } from './simulation/match.ts'
import { homes, roster, teams, type CourtId, type TeamId } from './simulation/roster.ts'
import { enableSound, play, playGroove } from './sound.ts'
import { controls, release } from './ui/controls.ts'
import { announce, badge, clearHud, showResults, updateHud } from './ui/hud.ts'
import { words } from './ui/locale.ts'

type Mode = 'home' | 'play' | 'paused' | 'interval' | 'finish'

const element = (id: string) => document.getElementById(id)!
const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!
const help = document.querySelector('dialog')!
const languages = document.querySelectorAll<HTMLButtonElement>('.languages button')
const levels = document.querySelectorAll<HTMLButtonElement>('[data-level]')
const canvas = document.querySelector('canvas')!
const context = canvas.getContext('webgl2', { antialias: true })
const view = context ? new View(canvas, context) : null
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

// Seconds of play left on screen after the buzzer, at half-time and at the end.
const breather = 1.3
const applause = 2.6

const courts = [...new Set(Object.values(homes))]

let language = preferredLanguage()
let languageError = false
let courtError = false
let mode: Mode = 'home'
const setup = () => ({ home: profile.team, away: profile.rival, court: profile.court, pick: profile.pick, level: profile.level })
let match = new Match(setup())
let newBest = false
let ended = 0
let last = 0
let animation = 0

const advance = controls(() => mode === 'play')

function status() {
  const t = words[language]
  const sound = button('sound')
  sound.title = profile.sound ? t.mute : t.unmute
  sound.setAttribute('aria-label', sound.title)
  sound.setAttribute('aria-pressed', String(profile.sound))

  const unavailable = !context || context.isContextLost()
  for (const control of ['start', 'resume', 'play-on', 'retry']) button(control).disabled = unavailable
  if (!view?.showing(profile.court)) button('start').disabled = true

  let notice = languageError || storageError ? t.storage : ''
  if (courtError) notice = t.courtError
  if (unavailable) notice = context ? t.interrupted : t.webgl
  element('notice').textContent = notice
}

function choices() {
  const t = words[language]
  element('team-name').replaceChildren(badge(profile.team), t.teams[profile.team])

  // Everyone but the team picked above, and every court with a note about its tricks.
  const options = <T extends string>(id: string, names: Record<T, string>, list: readonly T[], chosen: T) =>
    element(id).replaceChildren(...list.map(name => new Option(names[name], name, false, name === chosen)))
  options('rival', t.teams, (Object.keys(teams) as TeamId[]).filter(team => team !== profile.team), profile.rival)
  options('court', t.courts, courts, profile.court)
  element('trick').textContent = t.tricks[profile.court]

  element('squad').replaceChildren(...teams[profile.team].map((id, i) => {
    const traits = roster[id]
    const item = document.createElement('button')
    item.setAttribute('aria-pressed', String(i === profile.pick))
    item.setAttribute('aria-label', `${t.players[id]}, ${t.roles[id]}`)
    item.addEventListener('click', () => choosePlayer(i ? 1 : 0))
    const you = document.createElement('small')
    you.textContent = t.you
    const name = document.createElement('b')
    name.textContent = t.players[id]
    const role = document.createElement('span')
    role.textContent = t.roles[id]
    const skill = document.createElement('em')
    skill.textContent = t.skills[traits.skill]
    const stats = document.createElement('div')
    stats.className = 'stats'

    for (const key of ['speed', 'power', 'touch'] as const) {
      const stat = document.createElement('span')
      stat.textContent = t[key]
      const bar = document.createElement('i')
      bar.style.setProperty('--value', String(traits[key]))
      bar.setAttribute('role', 'img')
      bar.setAttribute('aria-label', t.rating(t[key], traits[key]))
      stats.append(stat, bar)
    }
    item.append(name, you, role, skill, stats)
    return item
  }))

  element('skill-note').textContent = t.skillNotes[roster[teams[profile.team][profile.pick]].skill]

  for (const choice of levels) {
    const level = choice.dataset.level as Level
    choice.textContent = t.levels[level]
    choice.setAttribute('aria-pressed', String(level === profile.level))
  }
  const { wins, margin } = profile.records[profile.level]
  element('record').textContent = t.record(wins, margin)
}

function summary() {
  const t = words[language]
  if (mode === 'paused') element('headline').textContent = t.paused
  if (mode !== 'finish' && mode !== 'interval') return
  element('headline').textContent = mode === 'interval' ? t.interval : match.winner === 0 ? t.won : t.lost
  showResults(match, t, newBest)
}

function localize() {
  const t = words[language]
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  document.title = title[language]
  document.querySelector('h1')!.setAttribute('aria-label', title[language])
  canvas.setAttribute('aria-label', title[language])
  for (const choice of languages) choice.setAttribute('aria-pressed', String(choice.lang.startsWith(language)))

  for (const [key, value] of Object.entries(t)) {
    if (typeof value !== 'string') continue

    for (const item of document.querySelectorAll(`[data-text="${key}"]`)) item.textContent = value
    for (const item of document.querySelectorAll(`[data-label="${key}"]`)) {
      item.setAttribute('aria-label', value)
      if (item.matches('button, a')) item.setAttribute('title', value)
    }
  }

  // The lists in the help: props, courts, and every skill with whose it is.
  const list = (id: string, entries: readonly (readonly [string, string])[]) =>
    element(id).replaceChildren(...entries.flatMap(([name, note]) => {
      const term = document.createElement('dt')
      term.textContent = name
      const text = document.createElement('dd')
      text.textContent = note
      return [term, text]
    }))
  list('prop-list', Object.values(t.propNotes))
  list('court-list', courts.map(court => [t.courts[court], t.tricks[court]]))
  list('skill-list', Object.values(roster).map(({ id, skill }) => [`${t.skills[skill]} · ${t.players[id]}`, t.skillNotes[skill]]))

  choices()
  status()
  summary()
}

function draw(now: number, dt: number) {
  if (!view || context?.isContextLost()) return
  if (mode === 'home') {
    view.home(now / 1000, profile.team, profile.pick, dt)
    return
  }
  view.play(match, dt)
  updateHud(match, words[language], (x, y, z) => view.project(x, y, z))
}

function show(next: Mode) {
  cancelAnimationFrame(animation)
  release()
  mode = next
  document.body.dataset.mode = mode

  element('home').hidden = next !== 'home'
  element('hud').hidden = next !== 'play'
  element('sheet').hidden = next === 'home' || next === 'play'
  element('results').hidden = next !== 'finish' && next !== 'interval'
  button('resume').hidden = next !== 'paused'
  button('play-on').hidden = next !== 'interval'
  button('retry').hidden = next === 'interval'
  button('retry').classList.toggle('primary', next === 'finish')

  status()
  summary()
  last = performance.now()
  draw(last, 0)
  playGroove(next === 'play' && profile.sound)

  if (view && (next === 'play' || (next === 'home' && !reducedMotion.matches))) animation = requestAnimationFrame(tick)
}

function tick(now: number) {
  // The first frame can carry a timestamp from just before the mode changed.
  const dt = Math.min(0.1, Math.max(0, now - last) / 1000)

  if (mode === 'play') {
    advance(match, last, Math.max(last, now))
    last = Math.max(last, now)

    for (const cue of match.drain()) {
      view?.react(cue, match)
      announce(cue, match, words[language])
      // Only the person's own steps tick, or the count would be impossible to follow.
      if (cue.type !== 'step' || cue.player?.index === match.control) play(cue)
    }
    draw(now, dt)

    if (match.stopped) {
      ended += dt
      if (match.interval) {
        if (ended > breather) {
          show('interval')
          return
        }
      } else if (ended > applause) {
        newBest = match.winner === 0 && recordResult(profile.level, match.score[0] - match.score[1])
        choices()
        show('finish')
        return
      }
    }
  } else if (now - last >= 1000 / 45 && !help.open) {
    last = now
    draw(now, dt)
  }

  animation = requestAnimationFrame(tick)
}

function start() {
  if (!context || context.isContextLost()) return

  if (!view?.showing(profile.court)) return
  match = new Match({ ...setup(), seed: Math.floor(Math.random() * 2 ** 32) })
  match.plan = profile.plan
  ended = 0
  newBest = false
  clearHud()
  view?.begin(match)
  enableSound(profile.sound)
  show('play')
}

function playOn() {
  if (mode !== 'interval' || !context || context.isContextLost()) return
  match.startSecondHalf()
  ended = 0
  clearHud()
  view?.begin(match)
  enableSound(profile.sound)
  show('play')
}

function changePlan() {
  if (mode !== 'play') return
  match.plan = plans[(plans.indexOf(match.plan) + 1) % plans.length]!
  profile.plan = match.plan
  save()
}

function pause() {
  if (mode === 'play') show('paused')
}

function resume() {
  if (mode !== 'paused' || !context || context.isContextLost()) return
  enableSound(profile.sound)
  show('play')
}

// Brings the chosen court on screen. A failed download leaves the last one up.
async function visit() {
  if (!view) return
  const { court } = profile
  status()
  try {
    await view.visit(court)
    courtError = false
  } catch (error) {
    console.error('Could not load the court', error)
    courtError = court === profile.court
  }
  status()
  draw(performance.now(), 0)
}

function changeTeam(by: 1 | -1) {
  if (mode !== 'home') return
  const all = Object.keys(teams) as TeamId[]
  const old = profile.team
  profile.team = all[(all.indexOf(old) + by + all.length) % all.length]!
  // Nobody plays themselves, so a clash hands the rivals the team just left.
  if (profile.rival === profile.team) profile.rival = old
  save()
  choices()
  status()
  draw(performance.now(), 1)
}

// Redrawing the card replaces its buttons, so put the focus back on the chosen one.
function choosePlayer(pick: 0 | 1) {
  if (mode !== 'home') return
  const focused = element('squad').contains(document.activeElement)
  profile.pick = pick
  save()
  choices()
  status()
  if (focused) element('squad').querySelector<HTMLButtonElement>('[aria-pressed="true"]')!.focus()
  draw(performance.now(), 1)
}

for (const choice of languages) {
  choice.addEventListener('click', () => {
    language = choice.lang === 'en' ? 'en' : 'zh'
    languageError = !setLanguage(language)
    localize()
  })
}

for (const choice of levels) {
  choice.addEventListener('click', () => {
    profile.level = choice.dataset.level as Level
    save()
    choices()
    status()
  })
}

button('sound').addEventListener('click', () => {
  profile.sound = !profile.sound
  enableSound(profile.sound)
  playGroove(mode === 'play' && profile.sound)
  save()
  status()
})

button('guide').addEventListener('click', () => help.showModal())
button('prev-team').addEventListener('click', () => changeTeam(-1))
button('next-team').addEventListener('click', () => changeTeam(1))
element('rival').addEventListener('change', event => {
  profile.rival = (event.target as HTMLSelectElement).value as TeamId
  save()
  status()
})
element('court').addEventListener('change', event => {
  profile.court = (event.target as HTMLSelectElement).value as CourtId
  save()
  choices()
  void visit()
})
button('start').addEventListener('click', start)
button('retry').addEventListener('click', start)
button('menu').addEventListener('click', () => show('home'))
button('pause').addEventListener('click', pause)
button('resume').addEventListener('click', resume)
button('play-on').addEventListener('click', playOn)
button('plan').addEventListener('click', changePlan)

window.addEventListener('keydown', event => {
  if (help.open || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return

  // Arrow keys inside a list pick from the list.
  if (event.target instanceof HTMLSelectElement) return

  if (mode === 'home' && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
    event.preventDefault()
    changeTeam(event.code === 'ArrowLeft' ? -1 : 1)
  } else if (mode === 'home' && (event.code === 'ArrowUp' || event.code === 'ArrowDown')) {
    event.preventDefault()
    choosePlayer(profile.pick ? 0 : 1)
  } else if (mode === 'play' && (event.code === 'KeyQ' || event.code === 'KeyU')) {
    changePlan()
  } else if (event.code === 'Escape' || event.code === 'KeyP') {
    if (mode === 'paused') resume()
    else if (mode === 'play') pause()
    else if (mode === 'finish') show('home')
  } else if (event.code === 'KeyR' && (mode === 'paused' || mode === 'finish')) {
    start()
  } else if ((event.code === 'Enter' || event.code === 'Space') &&
    !(event.target instanceof Element && event.target.closest('button, a'))) {
    // During play the space bar shoots, which the controls handle.
    if (mode === 'play') return
    event.preventDefault()
    if (mode === 'paused') resume()
    else if (mode === 'interval') playOn()
    else start()
  }
})

// Pausing drops held inputs, and the next frame starts with a fresh clock.
window.addEventListener('blur', pause)
window.addEventListener('pagehide', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})

canvas.addEventListener('webglcontextlost', () => {
  pause()
  status()
})

canvas.addEventListener('webglcontextrestored', () => {
  status()
  draw(performance.now(), 0)
})

new ResizeObserver(() => {
  view?.resize()
  draw(performance.now(), 0)
}).observe(canvas)

localize()
show('home')
void visit()
rememberGame(id)
