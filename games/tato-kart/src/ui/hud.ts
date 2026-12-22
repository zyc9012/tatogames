import { beside, type Frame } from '../maps/course.ts'
import { courses, type Course } from '../maps/index.ts'
import { launchWindow } from '../simulation/jets.ts'
import { laps, replayAt, type Race, type Sample } from '../simulation/race.ts'
import type { words } from './locale.ts'

const hud = document.getElementById('hud')!
const lap = document.getElementById('lap')!
const clock = document.getElementById('clock')!
const gap = document.getElementById('gap')!
const speed = document.getElementById('speed')!
const tank = document.getElementById('fuel')!
const tanks = document.getElementById('tanks')!
const percent = document.getElementById('percent')!
const action = document.getElementById('action')!
const prompt = document.getElementById('prompt')!
const marker = document.getElementById('marker')!
const rival = document.getElementById('rival')!

// Fit the route without stretching it or changing the arrow and ghost sizes.
function chart({ circuit }: Course) {
  const xs = circuit.map(p => p.x)
  const zs = circuit.map(p => p.z)
  const left = Math.min(...xs)
  const top = Math.min(...zs)
  const width = Math.max(...xs) - left
  const height = Math.max(...zs) - top
  const scale = 350 / Math.max(width, height)

  function point(p: Pick<Frame, 'x' | 'z'>) {
    const x = 215 + (p.x - left - width / 2) * scale
    const y = 210 + (p.z - top - height / 2) * scale
    return `${x.toFixed(1)} ${y.toFixed(1)}`
  }

  const route = circuit.filter((_, i) => i % 6 === 0).map(point)
  return { point, path: `M${route.join(' ')}Z` }
}

const charts = new Map(courses.map(course => [course.id, chart(course)]))

export function showRoute(course: Course) {
  const { point, path } = charts.get(course.id)!
  const grid = course.frameAt(0)
  const start = `translate(${point(grid)})`
  document.getElementById('route')!.setAttribute('d', path)
  document.getElementById('preview-route')!.setAttribute('d', path)
  document.getElementById('preview-start')!.setAttribute('transform', start)
  document.getElementById('finish-line')!.setAttribute('transform', `${start} rotate(${grid.angle * 180 / Math.PI})`)
}

export function format(ms: number) {
  const minutes = Math.floor(ms / 60000).toString().padStart(2, '0')
  const seconds = Math.floor(ms / 1000 % 60).toString().padStart(2, '0')
  const fraction = (ms % 1000).toString().padStart(3, '0')

  return `${minutes}:${seconds}.${fraction}`
}

export function delta(ms: number) {
  return `${ms < 0 ? '−' : '+'}${(Math.abs(ms) / 1000).toFixed(3)} s`
}

function label(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value
}

export function instruments(race: Race, trace: Sample[] | null, t: typeof words.en) {
  const ms = race.ms
  const completed = race.splits.length
  const ready = race.tanks > 0 && !race.nitro
  const full = race.tanks === 2
  const fuel = `${full ? 100 : Math.floor((race.charge - race.tanks) * 100)}%`
  const { jets } = race

  label(lap, `${Math.min(laps, completed + 1)} / ${laps}`)
  label(clock, format(ms))
  label(speed, String(Math.round(race.speed * 3.6)))
  hud.classList.toggle('ready', ready)
  hud.classList.toggle('full', full)
  hud.classList.toggle('jet-ready', !!jets.available || (launchWindow(race.time) && !jets.kind))
  const stock = String(race.tanks)
  const description = t.tanks.replace('{n}', stock)
  if (tanks.dataset.count !== stock) tanks.dataset.count = stock
  if (tanks.getAttribute('aria-label') !== description) tanks.setAttribute('aria-label', description)
  tank.style.width = fuel
  label(percent, full ? t.full : fuel)

  const touch = document.body.classList.contains('touch')
  const { frameAt } = race.course
  const frame = frameAt(race.distance)
  let cue = ''
  if (race.time < 0) cue = touch ? t.launchTouch : t.launchKey
  else if (race.impact) cue = t.hit
  else if (Math.cos(race.heading - frame.angle) < -0.2) cue = t.wrongWay
  else if (jets.kind) cue = t[jets.kind]
  else if (race.drift.cue) cue = t[race.drift.cue]
  else if (race.boost) cue = t.boosting
  else if (ready) cue = touch ? t.tap : t.ready
  label(action, cue)

  const { point } = charts.get(race.course.id)!
  const kart = point(beside(frame, race.offset))
  marker.setAttribute('transform', `translate(${kart}) rotate(${race.facing * 180 / Math.PI})`)

  const ghost = trace ? replayAt(trace, ms) : undefined
  rival.style.display = ghost ? '' : 'none'
  gap.hidden = !trace || race.time < 0

  if (ghost && trace) {
    const position = point(beside(frameAt(ghost.distance), ghost.offset))
    rival.setAttribute('transform', `translate(${position})`)

    const difference = race.gap(trace)
    gap.classList.toggle('behind', difference > 0)
    label(gap, delta(difference))
  }

  let message = ''
  const last = race.splits.at(-1)
  if (jets.available) {
    const hint = jets.available > 1 ? 'pair' : jets.kind ? 'second' : 'single'
    message = (touch ? t.touch : t.keys)[hint]
    prompt.style.setProperty('--window', String(jets.pressure - jets.available))
  } else if (race.time < 0) message = String(Math.ceil(-race.time - 1e-9))
  else if (race.time < 0.85) message = t.go
  else if (last && ms - last < 1800) message = `${t.lapName(completed)} · ${format(race.lapTimes[completed - 1]!)}`

  prompt.classList.toggle('count', !jets.available && race.time < 0.85)
  prompt.classList.toggle('jet', !!jets.available)
  label(prompt, message)

  return ghost
}
