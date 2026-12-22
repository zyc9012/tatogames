import { asphalt, beside, circuit, frameAt } from './course.ts'
import type { words } from './locale.ts'
import { laps, replayAt, type Race, type Sample } from './race.ts'

const hud = document.getElementById('hud')!
const lap = document.getElementById('lap')!
const clock = document.getElementById('clock')!
const gap = document.getElementById('gap')!
const speed = document.getElementById('speed')!
const tank = document.getElementById('fuel')!
const percent = document.getElementById('percent')!
const action = document.getElementById('action')!
const prompt = document.getElementById('prompt')!
const marker = document.getElementById('marker')!
const rival = document.getElementById('rival')!

const route = circuit.filter((_, i) => i % 8 === 0).map(p => `${Math.round(p.x)},${Math.round(p.z)}`)
document.getElementById('route')!.setAttribute('d', `M${route.join(' ')}Z`)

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
  const ready = race.charge === 1
  const fuel = `${Math.floor(race.charge * 100)}%`

  label(lap, `${Math.min(laps, completed + 1)} / ${laps}`)
  label(clock, format(ms))
  label(speed, String(Math.round(race.speed * 3.6)))
  hud.classList.toggle('ready', ready)
  tank.style.width = fuel
  label(percent, fuel)

  const touch = document.body.classList.contains('touch')
  const frame = frameAt(race.distance)
  let cue = ''
  if (race.impact) cue = t.hit
  else if (Math.cos(race.heading - frame.angle) < -0.2) cue = t.wrongWay
  else if (Math.abs(race.offset) > asphalt) cue = t.slow
  else if (race.boost) cue = t.boosting
  else if (ready) cue = touch ? t.tap : t.ready
  else if (Math.abs(race.slide) > 0.33) cue = t.drift
  label(action, cue)

  const { x, z } = beside(frame, race.offset)
  marker.setAttribute('transform', `translate(${x} ${z}) rotate(${race.facing * 180 / Math.PI})`)

  const ghost = trace ? replayAt(trace, ms) : undefined
  rival.style.display = ghost ? '' : 'none'
  gap.hidden = !trace || race.time < 0

  if (ghost && trace) {
    const point = beside(frameAt(ghost.distance), ghost.offset)
    rival.setAttribute('transform', `translate(${point.x} ${point.z})`)

    const difference = race.gap(trace)
    gap.classList.toggle('behind', difference > 0)
    label(gap, delta(difference))
  }

  let message = ''
  const last = race.splits.at(-1)
  if (race.time < 0) message = String(Math.ceil(-race.time - 1e-9))
  else if (race.time < 0.85) message = t.go
  else if (last && ms - last < 1800) message = `${t.lapName(completed)} · ${format(race.lapTimes[completed - 1]!)}`

  prompt.classList.toggle('count', race.time < 0.85)
  label(prompt, message)

  return ghost
}
