import { preferredLanguage, rememberGame, setLanguage } from '@tatogames/platform'

import { id, title } from '../game.json'
import { courses } from './maps/index.ts'
import { bestTime, profile, record, save, storageError } from './profile.ts'
import { View } from './render/view.ts'
import { laps, Race } from './simulation/race.ts'
import { driveSound, enableSound, play } from './sound.ts'
import { controls, release } from './ui/controls.ts'
import { delta, format, instruments, showRoute } from './ui/hud.ts'
import { words } from './ui/locale.ts'

type Mode = 'home' | 'race' | 'paused' | 'finish'

const element = (id: string) => document.getElementById(id)!
const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!
const help = document.querySelector('dialog')!
const languages = document.querySelectorAll<HTMLButtonElement>('.languages button')
const canvas = document.querySelector('canvas')!
const context = canvas.getContext('webgl2', { antialias: true })
const view = context ? new View(canvas, context) : null
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

let language = preferredLanguage()
let languageError = false
let mode: Mode = 'home'
let race = new Race(courses.find(course => course.id === profile.selected))
let result: ReturnType<typeof record> | undefined
let last = 0
let animation = 0

const advance = controls(() => mode === 'race')

function status() {
  const t = words[language]
  const sound = button('sound')
  sound.title = profile.sound ? t.mute : t.unmute
  sound.setAttribute('aria-label', sound.title)
  sound.setAttribute('aria-pressed', String(profile.sound))

  const best = bestTime(race.course)
  button('ghost').hidden = best === null
  button('ghost').setAttribute('aria-pressed', String(profile.ghost))
  element('personal').textContent = best === null ? '' : format(best)

  const unavailable = !context || context.isContextLost()
  for (const control of ['start', 'resume', 'retry']) button(control).disabled = unavailable

  let notice = languageError || storageError ? t.storage : ''
  if (unavailable) notice = context ? t.lost : t.webgl
  element('notice').textContent = notice
}

function summary() {
  const t = words[language]
  const headline = element('headline')

  if (mode === 'paused') headline.textContent = t.paused
  if (mode !== 'finish' || !result) return

  const { previous, faster } = result
  headline.textContent = faster ? t.record : t.finish
  element('total').textContent = format(race.ms)
  element('difference').textContent = previous === null ? '' : `${t.best} ${format(previous)}  ·  ${delta(race.ms - previous)}`

  element('splits').replaceChildren(...race.lapTimes.map((ms, i) => {
    const row = document.createElement('li')
    const value = document.createElement('b')
    value.textContent = format(ms)
    row.append(t.lapName(i + 1), value)
    return row
  }))

  element('fastest').textContent = format(result.bestLap)
}

function courseInfo() {
  const { course } = race
  const name = course.name[language]
  canvas.setAttribute('aria-label', name)
  element('course-name').textContent = name
  element('sheet-course').textContent = name
  element('length').textContent = `${(course.lapLength / 1000).toFixed(2)} km × ${laps} ${words[language].laps}`
}

function localize() {
  const t = words[language]
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  document.title = title[language]
  document.querySelector('h1')!.setAttribute('aria-label', title[language])
  courseInfo()

  for (const choice of languages) choice.setAttribute('aria-pressed', String(choice.lang.startsWith(language)))

  for (const [key, value] of Object.entries(t)) {
    if (typeof value !== 'string') continue

    for (const item of document.querySelectorAll(`[data-text="${key}"]`)) item.textContent = value
    for (const item of document.querySelectorAll(`[data-label="${key}"]`)) {
      item.setAttribute('aria-label', value)
      if (item.matches('button, a')) item.setAttribute('title', value)
    }
  }

  status()
  summary()
}

function draw(now: number) {
  if (!view || context?.isContextLost()) return

  const trace = profile.ghost ? profile.records[race.course.id]?.trace : null
  if (mode === 'home') view.garage(now / 1000, race.course)
  else if (mode === 'race') view.drive(race, instruments(race, trace ?? null, words[language]))
  else view.drive(race)
}

function show(next: Mode) {
  cancelAnimationFrame(animation)
  release()
  mode = next
  document.body.dataset.mode = mode

  element('home').hidden = next !== 'home'
  element('hud').hidden = next !== 'race'
  element('sheet').hidden = next === 'home' || next === 'race'
  element('results').hidden = next !== 'finish'
  button('resume').hidden = next !== 'paused'
  button('retry').classList.toggle('primary', next === 'finish')

  status()
  summary()
  last = performance.now()
  draw(last)

  if (next !== 'race') driveSound()
  if (view && (next === 'race' || (next === 'home' && !reducedMotion.matches))) {
    animation = requestAnimationFrame(tick)
  }
}

function tick(now: number) {
  if (mode === 'race') {
    const { time, boost, impact, tanks, nitro } = race
    const jetEnd = race.jets.until
    const completed = race.splits.length

    advance(race, last, now)
    last = Math.max(last, now)

    if (race.finished) {
      result = record(race)
      show('finish')
      play('finish')
      return
    }

    if (time < 0 && race.time >= 0) play('go')
    else if (time < 0 && Math.floor(time + 1e-9) !== Math.floor(race.time + 1e-9)) play('ready')
    else if (race.splits.length > completed) play('lap')
    else if (race.impact > impact) play('hit')
    else if (race.jets.until > jetEnd && race.time >= 0) play('jet')
    else if (race.boost > boost || race.nitro > nitro) play('boost')
    else if (race.tanks > tanks) play('full')

    driveSound(race)
    draw(now)
  } else if (now - last >= 1000 / 30 && !help.open) {
    last = now
    draw(now)
  }

  animation = requestAnimationFrame(tick)
}

function changeCourse(direction: number) {
  if (mode !== 'home') return

  const index = courses.indexOf(race.course)
  const course = courses[(index + direction + courses.length) % courses.length]!
  race = new Race(course)
  profile.selected = course.id
  save()

  courseInfo()
  showRoute(course)
  status()
  draw(performance.now())
}

function start() {
  if (!context || context.isContextLost()) return

  race = new Race(race.course)
  view?.skids.follow(race)
  result = undefined
  enableSound(profile.sound)
  show('race')
  play('ready')
}

function pause() {
  if (mode === 'race') show('paused')
}

function resume() {
  if (mode !== 'paused' || !context || context.isContextLost()) return

  enableSound(profile.sound)
  show('race')
}

for (const choice of languages) {
  choice.addEventListener('click', () => {
    language = choice.lang === 'en' ? 'en' : 'zh'
    languageError = !setLanguage(language)
    localize()
  })
}

button('sound').addEventListener('click', () => {
  profile.sound = !profile.sound
  enableSound(profile.sound)
  save()
  status()
})

button('ghost').addEventListener('click', () => {
  profile.ghost = !profile.ghost
  save()
  status()
})

button('guide').addEventListener('click', () => help.showModal())
button('prev-course').addEventListener('click', () => changeCourse(-1))
button('next-course').addEventListener('click', () => changeCourse(1))
button('start').addEventListener('click', start)
button('retry').addEventListener('click', start)
button('menu').addEventListener('click', () => show('home'))
button('pause').addEventListener('click', pause)
button('resume').addEventListener('click', resume)

window.addEventListener('keydown', event => {
  if (help.open || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return

  if (mode === 'home' && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
    event.preventDefault()
    changeCourse(event.code === 'ArrowLeft' ? -1 : 1)
  } else if (event.code === 'Escape' || event.code === 'KeyP') {
    if (mode === 'paused') resume()
    else if (mode === 'race') pause()
    else if (mode === 'finish') show('home')
  } else if (event.code === 'KeyR' && mode !== 'home') {
    start()
  } else if ((event.code === 'Enter' || event.code === 'Space') &&
    !(event.target instanceof Element && event.target.closest('button, a'))) {
    event.preventDefault()
    if (mode === 'paused') resume()
    else if (mode !== 'race') start()
  }
})

// Pausing drops held inputs and the next frame starts with a fresh clock.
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
  draw(performance.now())
})

new ResizeObserver(() => {
  view?.resize()
  draw(performance.now())
}).observe(canvas)

localize()
showRoute(race.course)
show('home')
rememberGame(id)
