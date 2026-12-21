import type { Language } from '@tatogames/platform'

import { title } from '../game.json'
import { words } from './locale.ts'
import { paints } from './materials.ts'
import { maxSpin, minimumTop } from './physics.ts'
import { profile } from './profile.ts'
import type { Session } from './session.ts'
import { circleTop } from './stroke.ts'
import { pockets, radius, type Point } from './table.ts'
import type { View } from './view.ts'

export const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!
export const languages = document.querySelectorAll<HTMLButtonElement>('.languages button')
const element = (id: string) => document.getElementById(id)!
const enter = button('enter').querySelector('span')!
const rack = element('rack')

export const numbers = Array.from({ length: 15 }, (_, i) => {
  const number = document.createElement('button')
  const label = document.createElement('span')
  label.textContent = String(i + 1)
  number.className = i < 8 ? 'ball' : 'ball stripe'
  number.style.setProperty('--color', paints[i < 8 ? i + 1 : i - 7]!)
  number.append(label)
  rack.append(number)
  return number
})

function write(item: HTMLElement, text: string) {
  if (item.textContent !== text) item.textContent = text
}

export function localize(language: Language) {
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  document.title = title[language]
  document.querySelector('h1')!.textContent = title[language]

  for (const choice of languages) choice.setAttribute('aria-pressed', String(choice.lang.startsWith(language)))

  for (const [key, value] of Object.entries(words[language])) {
    for (const node of document.querySelectorAll(`[data-text="${key}"]`)) node.textContent = value

    for (const node of document.querySelectorAll(`[data-label="${key}"]`)) {
      node.setAttribute('aria-label', value)
      if (node.matches('button, a')) node.setAttribute('title', value)
    }
  }
}

function mark(id: string, point: { x: number; y: number } | null) {
  const item = element(id)
  item.hidden = !point
  if (!point) return

  item.style.left = `${point.x}px`
  item.style.top = `${point.y}px`
}

// At an angle, opposite sides of the tip circle have different clearance.
// Sample only for the overlay; the shot uses the exact intersection.
function spinMask(cue: Point, angle: number) {
  const steps = 64
  const heights: number[] = []
  let blocked = false
  for (let i = 0; i <= steps; i++) {
    const side = maxSpin * (2 * i / steps - 1)
    const top = minimumTop(cue, angle, side)
    if (top > -circleTop(side)) blocked = true
    heights.push(top)
  }

  if (!blocked) return ''
  const edge = heights.map((top, i) => `${100 * i / steps}% ${(50 - 50 * top / maxSpin).toFixed(2)}%`)
  return `polygon(0% 100%, ${edge.join(',')}, 100% 100%)`
}

export function display(session: Session, view: View, language: Language) {
  const { game, gesture, state, selected } = session
  const t = words[language]
  const editing = state === 'edit'
  const { ball, pocket } = game.call
  const picking = gesture === 'call' || gesture === 'move' || (editing && selected !== null)

  element('prompt').hidden = state !== 'ready' && state !== 'paused'
  write(enter, state === 'ready' ? t.enter : t.resume)
  button('undo').disabled = !game.previous
  button('edit').disabled = game.rolling
  button('load').disabled = !profile.layout
  button('top').setAttribute('aria-pressed', String(session.top))
  button('sound').setAttribute('aria-pressed', String(profile.sound))
  button('sound').title = profile.sound ? t.mute : t.unmute
  button('sound').setAttribute('aria-label', button('sound').title)

  let count = 0
  numbers.forEach((node, i) => {
    const out = game.balls[i + 1]!.pocket !== null
    if (out) count++
    node.tabIndex = editing ? 0 : -1
    node.classList.toggle('out', out)
    node.classList.toggle('selected', (editing ? selected : ball) === i + 1)
  })

  const origin = selected === 0 && session.candidate && !session.blocked ? session.candidate : game.shotOrigin
  const tip = game.shotAim(origin)
  const mask = spinMask(origin, tip.angle)
  element('spin').hidden = gesture !== 'spin'
  document.body.style.setProperty('--tip-x', `${50 + tip.side * 50}%`)
  document.body.style.setProperty('--tip-y', `${50 - tip.top * 50}%`)
  document.body.style.setProperty('--spin-mask', mask)

  let status = session.fine ? t.fine : t.aim
  let feedback = ''

  if (state === 'paused') status = t.pause
  else if (game.rolling) status = t.rolling
  else if (editing) {
    status = t.edit
    feedback = session.note ? t[session.note] : selected !== null ? t.replace : t.editing
  } else if (gesture === 'call') {
    status = t.called
    feedback = t.select
  } else if (gesture === 'move') {
    status = t.move
    feedback = t.placing
  } else if (gesture === 'stroke') status = session.stroke.pull >= 7 ? t.push : t.pull
  else if (gesture === 'spin') {
    status = t.spin
    if (mask) feedback = t.railLimit
  } else if (gesture === 'zoom') status = t.zoom
  else if (session.free) {
    status = t.look
    feedback = t.observe
  } else if (game.result) feedback = t[game.result]
  else if (ball !== null || pocket !== null) {
    feedback = `${t.called} · ${ball ?? '—'} → ${t.pocket} ${pocket !== null ? pocket + 1 : '—'}`
  } else if (state === 'playing' && !game.shots && !session.fine) status = t.escape

  const speed = game.speed ? ` · ${game.speed.toFixed(2)} m/s` : ''
  write(element('stats'), `${t.shots} ${game.shots} · ${t.remaining} ${numbers.length - count}${speed}`)
  write(element('status'), status)
  write(element('feedback'), session.blocked ? t.blocked : feedback)

  const target = !game.rolling && !editing && ball !== null ? view.project(game.balls[ball]!, 3.5 * radius) : null
  const called = !game.rolling && !editing && pocket !== null ? view.project(pockets[pocket]!, 0.094) : null
  if (target && session.overhead) target.y -= innerHeight * 0.031
  if (called && session.overhead) called.y -= innerHeight * 0.045

  mark('target', target)
  mark('pocket', called)
  mark('cursor', picking && (session.candidate || gesture === 'call') ? session.cursor : null)
  element('cursor').classList.toggle('invalid', session.blocked)
}
