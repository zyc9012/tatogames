import { preferredLanguage, rememberGame, setLanguage } from '@tatogames/platform'

import { id, title } from '../game.json'
import type { Level } from './ai/brain.ts'
import { captain, enter, fixture, todays, week, win, type Cup } from './cup.ts'
import { keys, profile, recordCup, recordResult, save, storageError } from './profile.ts'
import { View, type Cast } from './render/view.ts'
import { Match, plans, type Setup } from './simulation/match.ts'
import { homes, roster, teams, type CourtId, type TeamId } from './simulation/roster.ts'
import { enableSound, play, playGroove } from './sound.ts'
import { assign, controls, gamepads, release } from './ui/controls.ts'
import { boardOf, type Device } from './ui/devices.ts'
import { announce, badge, clearHud, dealCards, showResults, updateHud } from './ui/hud.ts'
import { keyScreen, listKeys } from './ui/keyboard.ts'
import { actionOf, capFor, learnLayout, nameKey, walking, type Action, type Board } from './ui/keys.ts'
import { words } from './ui/locale.ts'
import { alone, pairUp, people, sit, type Seats } from './ui/party.ts'
import { isFriend, showBench, showPrizes, showWeek } from './ui/week.ts'

type Mode = 'home' | 'play' | 'paused' | 'interval' | 'finish' | 'prize'

const element = (id: string) => document.getElementById(id)!
const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!
const help = document.querySelector<HTMLDialogElement>('#help')!
const party = document.querySelector<HTMLDialogElement>('#party')!
const languages = document.querySelectorAll<HTMLButtonElement>('.languages button')
const levels = document.querySelectorAll<HTMLButtonElement>('[data-level]')
const events = document.querySelectorAll<HTMLButtonElement>('[data-event]')
const canvas = document.querySelector('canvas')!
const context = canvas.getContext('webgl2', { antialias: false })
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

// The cup under way, while the menu is set to it.
const running = () => profile.event === 'cup' ? profile.cup : null
const setup = (): Setup & { court: CourtId } => {
  const cup = running()
  if (cup) return { ...todays(cup), court: fixture(cup).court }
  // Before a cup starts there is no fixture yet, so the menu shows the team at home.
  const court = profile.event === 'cup' ? homes[profile.team] : profile.court
  return { home: profile.team, away: profile.rival, court, pick: profile.pick, level: profile.level }
}
let match = new Match(setup())
let newBest = false
// The cup as it was when its match was won, until the player moves on from the result.
let beaten: Cup | null = null
// Whether the button that ends a cup early has been pressed once.
let leaving = false
// Who plays with what. Only kept until the page closes, because gamepads come and go.
let seats: Seats = alone
let playing: Device[] = ['solo']
let padLost = false
let ended = 0
let last = 0
let animation = 0

// Whether a dialog covers the page and takes every key for itself.
const busy = () => document.querySelector('dialog[open]') !== null

const keyboard = keyScreen({
  words: () => words[language],
  keys,
  keep(changed) {
    for (const board of Object.keys(changed) as Board[]) {
      const layout = changed[board]
      if (layout) profile.keys = { ...profile.keys, [board]: layout }
      else delete profile.keys[board]
    }
    save()
    showKeys()
    status()
  },
})

const advance = controls({
  playing: () => mode === 'play',
  keys,
  plan: changePlan,
  // Pauses a match, and otherwise does what the big button does.
  menu: () => {
    if (mode === 'play') pause()
    else if (!busy()) proceed()
  },
})

function status() {
  const t = words[language]
  const sound = button('sound')
  sound.title = profile.sound ? t.mute : t.unmute
  sound.setAttribute('aria-label', sound.title)
  sound.setAttribute('aria-pressed', String(profile.sound))

  const unavailable = !context || context.isContextLost()
  for (const control of ['start', 'resume', 'play-on', 'retry']) button(control).disabled = unavailable
  // Choosing a prize or entering the cup needs no court.
  const instant = profile.event === 'cup' && (!profile.cup || profile.cup.prize)
  if (!instant && !view?.showing(setup().court)) button('start').disabled = true

  let notice = languageError || storageError ? t.storage : ''
  if (courtError) notice = t.courtError
  if (padLost && mode === 'paused') notice = t.padLost
  if (unavailable) notice = context ? t.interrupted : t.webgl
  element('notice').textContent = notice
}

// What the menu shows: a single match to set up, a cup to enter, or the one under way.
function agenda() {
  const t = words[language]
  const cup = running()
  const cupping = profile.event === 'cup'
  for (const choice of events) choice.setAttribute('aria-pressed', String(choice.dataset.event === profile.event))
  element('week').hidden = !cup
  document.querySelector<HTMLElement>('.team')!.hidden = document.querySelector<HTMLElement>('.levels')!.hidden = cup !== null
  document.querySelector<HTMLElement>('.versus')!.hidden = cupping
  element('cup-intro').hidden = !cupping || cup !== null
  button('over').hidden = !cup
  button('over').textContent = leaving ? t.sure : t.startOver
  button('over').classList.toggle('sure', leaving)

  button('start').textContent = cup?.prize ? t.choosePrize : cup ? t.playDay(t.days[cup.day]!) : cupping ? t.enter : t.start
  if (cup) showWeek(cup, t)
  const level = cup?.level ?? profile.level
  const { wins, margin } = profile.records[level]
  element('record').textContent = cupping ? t.cupsWon(profile.cups[level], t.levels[level]) : t.record(wins, margin)
}

// Everything there is to play with here and now.
const around = (): Device[] => [
  'left', 'right', ...(navigator.maxTouchPoints > 0 ? ['touch' as const] : []), ...gamepads().map(({ index }) => `pad${index}` as Device).slice(0, 4),
]

const joined = () => people(seats, profile.pick, profile.event === 'cup')

// Esc always pauses, and so does P until somebody needs it for something else.
const pauses = (code: string) => code === 'Escape' || (code === 'KeyP' && !joined().some(({ device }) => {
  const board = boardOf(device)
  return board && actionOf(keys()[board], code)
}))

// Writes the keys in use wherever the page names one.
function showKeys() {
  const t = words[language]
  const [first] = joined()
  const layout = keys()[boardOf(first!.device) ?? 'solo']
  for (const cap of document.querySelectorAll<HTMLElement>('[data-key]')) cap.textContent = capFor(layout, cap.dataset.key as Action, t)

  listKeys(element('key-list'), layout, t)
  dealCards(playing, keys(), t)
  const spare = pauses('KeyP')
  document.querySelector('.shortcuts')!.textContent = t.shortcuts(spare ? `${nameKey('KeyP', t)} / Esc` : 'Esc')
  button('pause').setAttribute('aria-keyshortcuts', spare ? 'P Escape' : 'Escape')
  invite()
}

// Who plays with what, in the dialog and on the button that opens it.
function invite() {
  const t = words[language]
  const cup = profile.event === 'cup'
  const { home, away, pair = teams[home!] } = setup()
  const pick = running()?.pick ?? profile.pick
  const cast = [pair[pick], pair[pick ? 0 : 1], ...teams[away!]]
  const roles = [t.you, t.plan, t.rival, t.rival]
  const all = joined()
  button('crowd').textContent = t.partyCount(all.length)

  const shape = all.length === 1 ? 'alone' : all.length === 2 ? seats[1] ? 'together' : 'versus' : ''
  for (const preset of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
    preset.setAttribute('aria-pressed', String(preset.dataset.preset === shape))
    preset.hidden = cup && preset.dataset.preset === 'versus'
  }

  const free = around()
  let number = 0
  element('seats').replaceChildren(...cast.slice(0, cup ? 2 : 4).map((id, seat) => {
    const device = seats[seat] ?? null
    const row = document.createElement('label')
    const mark = document.createElement('i')
    if (device) mark.dataset.person = String(++number)
    mark.textContent = device ? t.person(number) : ''
    mark.hidden = !device
    const who = document.createElement('span')
    who.style.gridColumn = '2'
    const name = document.createElement('b')
    name.textContent = t.players[id]
    const role = document.createElement('small')
    role.textContent = roles[seat]!
    who.append(name, role)

    const select = document.createElement('select')
    const names = (one: Device) => one === 'left' || one === 'right' ? t.keysOf(walking(keys()[one], t))
      : one === 'solo' || one === 'touch' ? t.devices[one] : t.gamepad(Number(one.slice(3)) + 1)
    if (seat) select.append(new Option(t.devices.none, '', false, !device))
    else if (all.length === 1) select.append(new Option(t.devices.solo, 'solo', false, device === 'solo'))
    // A gamepad that has gone quiet stays on the list for as long as somebody holds it.
    for (const one of device && device !== 'solo' && !free.includes(device) ? [...free, device] : free) select.append(new Option(names(one), one, false, one === device))
    select.disabled = seat === 0 && all.length === 1
    select.addEventListener('change', () => {
      seats = sit(seats, seat, (select.value || null) as Device | null, around())
      showKeys()
      element('seats').querySelectorAll('select')[seat]?.focus()
    })
    row.append(mark, who, select)
    const item = document.createElement('li')
    item.append(row)
    return item
  }))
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
  agenda()
  invite()
}

function summary() {
  const t = words[language]
  const cup = running()
  button('retry').textContent = cup && mode === 'finish' ? t.again : t.retry
  if (mode === 'paused') element('headline').textContent = t.paused
  if (mode === 'prize' && cup) {
    element('headline').textContent = t.choosePrize
    showPrizes(cup, t, take)
  }
  showBench(mode === 'interval' ? cup : null, t)
  if (mode !== 'finish' && mode !== 'interval') return

  const over = beaten !== null && beaten.day === week - 1
  // With people on both sides nobody at the screen simply wins or loses.
  const verdict = match.joined(1) ? t.teamWon(t.teams[match.winner === 0 ? match.home : match.away]) : match.winner === 0 ? t.won : t.lost
  const result = over ? t.cupWon : beaten ? t.dayWon(t.days[beaten.day]!) : verdict
  element('headline').textContent = mode === 'interval' ? t.interval : result
  showResults(match, t, newBest)

  const joined = element('joined')
  joined.hidden = !beaten
  if (!beaten) return
  const [a, b] = teams[match.away]
  joined.textContent = over ? t.cupsWon(profile.cups[beaten.level], t.levels[beaten.level]) : t.joined(t.players[a], t.players[b])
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
  list('gear-list', Object.values(t.gear))
  list('court-list', courts.map(court => [t.courts[court], t.tricks[court]]))
  list('skill-list', Object.values(roster).map(({ id, skill }) => [`${t.skills[skill]} · ${t.players[id]}`, t.skillNotes[skill]]))

  choices()
  showKeys()
  keyboard.render()
  status()
  summary()
}

// The two on the main menu, the person's player first.
function lineup(): Cast[] {
  const cup = running()
  if (cup) return [{ id: captain(cup), team: cup.team, gear: cup.gear[0] }, { id: cup.mate, team: cup.team, gear: cup.gear[1] }]
  const { team, pick } = profile
  return [{ id: teams[team][pick], team }, { id: teams[team][pick ? 0 : 1], team }]
}

function draw(now: number, dt: number) {
  if (!view || context?.isContextLost()) return
  if (mode === 'home') {
    view.home(now / 1000, lineup(), dt)
    return
  }
  view.play(match, dt)
  updateHud(match, words[language], (x, y, z) => view.project(x, y, z), playing)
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
  element('prizes').hidden = next !== 'prize'
  button('claim').hidden = next !== 'finish' || !running()?.prize
  button('rekey').hidden = next !== 'paused'
  button('retry').hidden = next === 'interval' || next === 'prize' || (next === 'finish' && beaten !== null)
  button('retry').classList.toggle('primary', next === 'finish')
  button('menu').classList.toggle('primary', next === 'finish' && beaten !== null && !running())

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
    view?.keepPace(now - last)
    advance(match, last, Math.max(last, now))
    // A gamepad can pause the match from in there.
    if (mode !== 'play') return
    last = Math.max(last, now)

    for (const cue of match.drain()) {
      view?.react(cue, match)
      announce(cue, match, words[language])
      // Only people's own steps tick, or the count would be impossible to follow.
      if (cue.type !== 'step' || (cue.player && match.plays(cue.player))) play(cue)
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
        settle()
        show('finish')
        return
      }
    }
  } else if (now - last >= 1000 / 45 && !busy()) {
    last = now
    draw(now, dt)
  }

  animation = requestAnimationFrame(tick)
}

// Books a finished match, in the cup or on its own.
function settle() {
  const cup = running()
  const won = match.winner === 0
  // A match between people says nothing about the level.
  if (!cup) newBest = won && !match.joined(1) && recordResult(profile.level, match.score[0] - match.score[1])
  else if (won) {
    beaten = cup
    const next = win(cup)
    profile.cup = next.day < week ? next : null
    if (!profile.cup) recordCup(cup.level)
    save()
  }
  choices()
}

// Puts on a prize and moves on to the next day.
function take(cup: Cup) {
  profile.cup = cup
  save()
  home()
}

// What the biggest button on screen does.
function proceed() {
  if (mode === 'paused') resume()
  else if (mode === 'interval') playOn()
  else if (mode === 'home') setOff()
  else if (mode === 'finish' && beaten) button(running() ? 'claim' : 'menu').click()
  else if (mode === 'finish') start()
}

// Back to the menu, which may have moved on to another day and another court.
function home() {
  beaten = null
  leaving = false
  choices()
  show('home')
  void visit()
}

function setOff() {
  if (profile.event === 'cup' && !profile.cup) {
    profile.cup = enter(profile.team, profile.pick, profile.level, Math.floor(Math.random() * 2 ** 32))
    save()
    home()
  } else if (running()?.prize) show('prize')
  else start()
}

function start() {
  if (!context || context.isContextLost()) return

  if (!view?.showing(setup().court)) return
  const all = joined()
  playing = all.map(({ device }) => device)
  assign(playing)
  match = new Match({ ...setup(), people: all.map(({ index }) => index), seed: Math.floor(Math.random() * 2 ** 32) })
  match.orders[0] = profile.plan
  ended = 0
  newBest = false
  clearHud()
  dealCards(playing, keys(), words[language])
  view?.begin(match)
  enableSound(profile.sound)
  show('play')
}

function playOn() {
  if (mode !== 'interval' || !context || context.isContextLost()) return
  const cup = running()
  const { value } = element('sub') as HTMLSelectElement
  if (cup && isFriend(cup, value) && value !== cup.mate) {
    match.substitute(cup.pick ? 0 : 1, value)
    profile.cup = { ...cup, mate: value }
    save()
    choices()
  }
  match.startSecondHalf()
  ended = 0
  clearHud()
  view?.begin(match)
  enableSound(profile.sound)
  show('play')
}

// Two people on one side sort it out between themselves.
function changePlan(person: number) {
  const me = match.players[match.people[person] ?? -1]
  if (mode !== 'play' || !me || match.plays(match.mate(me))) return
  const { side } = me
  match.orders[side] = plans[(plans.indexOf(match.orders[side]) + 1) % plans.length]!
  if (person) return
  profile.plan = match.orders[side]
  save()
}

function pause() {
  if (mode === 'play') show('paused')
}

function resume() {
  if (mode !== 'paused' || !context || context.isContextLost()) return
  padLost = false
  enableSound(profile.sound)
  show('play')
}

// Brings the chosen court on screen. A failed download leaves the last one up.
async function visit() {
  if (!view) return
  const { court } = setup()
  status()
  try {
    await view.visit(court)
    courtError = false
  } catch (error) {
    console.error('Could not load the court', error)
    courtError = court === setup().court
  }
  status()
  draw(performance.now(), 0)
}

function changeEvent(event: 'match' | 'cup') {
  if (mode !== 'home') return
  profile.event = event
  leaving = false
  save()
  choices()
  void visit()
}

function changeTeam(by: 1 | -1) {
  if (mode !== 'home' || running()) return
  const all = Object.keys(teams) as TeamId[]
  const old = profile.team
  profile.team = all[(all.indexOf(old) + by + all.length) % all.length]!
  // Nobody plays themselves, so a clash hands the rivals the team just left.
  if (profile.rival === profile.team) profile.rival = old
  save()
  choices()
  draw(performance.now(), 1)
  // Before a cup, every team waits on its own court.
  void visit()
}

// Redrawing the card replaces its buttons, so put the focus back on the chosen one.
function choosePlayer(pick: 0 | 1) {
  if (mode !== 'home' || running()) return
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

for (const choice of events) choice.addEventListener('click', () => changeEvent(choice.dataset.event === 'cup' ? 'cup' : 'match'))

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
element('mate').addEventListener('change', event => {
  const { value } = event.target as HTMLSelectElement
  const cup = running()
  if (!cup || !isFriend(cup, value)) return
  profile.cup = { ...cup, mate: value }
  save()
  choices()
  element('mate').focus()
  draw(performance.now(), 1)
})
// The first press only asks, and pressing anything else takes the question back.
button('over').addEventListener('click', () => {
  if (!leaving) {
    leaving = true
    agenda()
    return
  }
  profile.cup = null
  save()
  home()
})
button('over').addEventListener('blur', () => {
  if (!leaving) return
  leaving = false
  agenda()
})
button('start').addEventListener('click', setOff)
button('claim').addEventListener('click', () => show('prize'))
button('retry').addEventListener('click', start)
button('menu').addEventListener('click', home)
button('pause').addEventListener('click', pause)
button('resume').addEventListener('click', resume)
button('play-on').addEventListener('click', playOn)
button('plan').addEventListener('click', () => changePlan(Math.max(0, playing.indexOf('touch'))))
button('crowd').addEventListener('click', () => party.showModal())
for (const opener of document.querySelectorAll('.change-keys')) {
  // Opens on whichever keys are in use.
  opener.addEventListener('click', () => keyboard.open(joined().map(({ device }) => boardOf(device)).find(Boolean) ?? 'solo'))
}
for (const preset of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
  preset.addEventListener('click', () => {
    seats = preset.dataset.preset === 'alone' ? alone : pairUp(preset.dataset.preset === 'versus', around())
    showKeys()
  })
}

window.addEventListener('gamepadconnected', invite)
window.addEventListener('gamepaddisconnected', event => {
  const lost = `pad${event.gamepad.index}` as Device
  // Hold the match for somebody whose gamepad has gone, and free the seat at the menu.
  if (mode === 'play' && playing.includes(lost)) {
    padLost = true
    pause()
  } else if (mode === 'home') seats = seats.includes(lost) ? sit(seats, seats.indexOf(lost), seats[0] === lost ? 'left' : null, around()) : seats
  showKeys()
})

window.addEventListener('keydown', event => {
  if (busy() || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return

  // Arrow keys inside a list pick from the list.
  if (event.target instanceof HTMLSelectElement) return

  if (mode === 'home' && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
    event.preventDefault()
    changeTeam(event.code === 'ArrowLeft' ? -1 : 1)
  } else if (mode === 'home' && (event.code === 'ArrowUp' || event.code === 'ArrowDown')) {
    event.preventDefault()
    choosePlayer(profile.pick ? 0 : 1)
  } else if (pauses(event.code)) {
    if (mode === 'paused') resume()
    else if (mode === 'play') pause()
    else if (mode === 'finish' || mode === 'prize') home()
  } else if (event.code === 'KeyR' && (mode === 'paused' || (mode === 'finish' && !beaten))) {
    start()
  } else if ((event.code === 'Enter' || event.code === 'Space') &&
    !(event.target instanceof Element && event.target.closest('button, a'))) {
    // During play the space bar shoots, which the controls handle.
    if (mode === 'play') return
    event.preventDefault()
    proceed()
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
  view?.restore()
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
void learnLayout().then(() => {
  showKeys()
  keyboard.render()
})
rememberGame(id)
