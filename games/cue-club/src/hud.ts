import type { Language } from '@tatogames/platform'

import { title } from '../game.json'
import { remaining } from './eight-ball.ts'
import { words } from './locale.ts'
import type { Match } from './match.ts'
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

function write(item: Element, text: string) {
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

function score(match: Match, language: Language) {
  const t = words[language]
  const { options, winner } = match
  const names = [options.names[0] || t.one, options.names[1] || t.two] as const
  const rackNo = match.score[0] + match.score[1] + (winner === null ? 1 : 0)
  write(element('rackNo'), t.rackNo.replace('{n}', String(rackNo)))
  write(element('race'), options.raceTo === 1 ? t.single : options.raceTo === 3 ? t.three : t.five)

  for (const player of [0, 1] as const) {
    const group = match.groupFor(player)
    const left = group ? remaining(match.balls, group) : 0
    const label = !group ? t.openTable : !left && winner === null ? t.onEight : `${t[group]} · ${t.remaining} ${left}`
    element(`seat${player}`).setAttribute('aria-current', String((winner ?? match.turn) === player))
    write(element(`player${player}`), names[player])
    write(element(`group${player}`), label)
    write(element(`score${player}`), String(match.score[player]))

    if (winner !== null) {
      const { shots, made, fouls } = match.stats[player]
      const values = [names[player], match.score[player], shots, made, fouls]
      const cells = element(`row${player}`).children
      values.forEach((value, index) => write(cells[index]!, String(value)))
    }
  }

  const clock = element('clock')
  clock.hidden = !options.seconds || !match.active || match.rolling
  clock.classList.toggle('urgent', match.secondsLeft <= 10)
  write(clock, `${Math.ceil(match.secondsLeft)}s`)
  return names
}

function menu(session: Session, language: Language) {
  const { match, state } = session
  const t = words[language]
  document.body.toggleAttribute('data-match', !!match)
  document.body.toggleAttribute('data-overhead', session.overhead)
  element('prompt').hidden = state === 'playing' || state === 'edit'
  element('turnInfo').hidden = element('matchMenu').hidden = element('scoreboard').hidden = !match
  element('firstShot').hidden = button('versus').hidden = !!match
  button('enter').hidden = !!match && !match.active
  write(element('subtitle'), match ? t.match : t.practice)
  write(element('resetLabel'), match ? t.restartMatch : t.reset)
  button('reset').setAttribute('aria-label', match ? t.restartMatch : t.reset)
  element('moveKey').hidden = !!match && !match.hand
  element('callKey').hidden = !!match?.breaking

  const short = match?.result === 'shortBreak'
  button('accept').hidden = button('giveBreak').hidden = !short
  button('spot').hidden = !match?.decision || short
  button('takeBreak').hidden = !match?.decision
  element('breakdown').hidden = !match || match.winner === null
  button('nextRack').hidden = !match || match.winner === null || match.finished
  button('rematch').hidden = !match?.finished
  if (!match) {
    element('clock').hidden = true
    write(enter, state === 'ready' ? t.enter : t.resume)
    return
  }

  const names = score(match, language)
  button('concede').hidden = !match.active || match.rolling
  button('safety').disabled = state !== 'playing' || match.breaking || match.rolling
  button('safety').setAttribute('aria-pressed', String(match.safety))
  write(enter, state === 'paused' ? t.resumeMatch : t.startTurn)

  if (state === 'playing') return
  const title = match.finished ? t.matchWon : match.winner !== null ? t.rackWon :
    match.decision ? t.choose : state === 'paused' ? t.pause : t.turn
  write(element('turnTitle'), `${names[match.winner ?? match.turn]} · ${title}`)
  write(element('ruling'), match.result ? t[match.result] : '')
  let hint = ''
  if (match.winner !== null && !match.finished) hint = `${t.nextBreak} · ${names[match.nextBreaker]}`
  else if (match.active && !match.rolling) {
    hint = match.breaking ? t.breakReady : match.hand === 'head' ? t.behindOnly :
      match.hand ? t.hand : match.canStrike ? '' : t.needCall
  }
  write(element('turnHint'), hint)
}

export function display(session: Session, view: View, language: Language) {
  const { game, match, gesture, state, selected } = session
  const t = words[language]
  const editing = state === 'edit'
  const aiming = state === 'playing' && !game.rolling && !session.free && (gesture === 'aim' || gesture === 'stroke')
  const automatic = aiming && (match || !game.result) ? game.automaticCall : null
  const { ball, pocket } = gesture === 'call' ? session.draft : automatic ?? game.call
  const picking = gesture === 'call' || gesture === 'move' || (editing && selected !== null)

  menu(session, language)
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

  if (state === 'handoff' && match) {
    status = match.finished ? t.matchWon : match.winner !== null ? t.rackWon : match.decision ? t.choose : t.turn
  } else if (state === 'paused') status = t.pause
  else if (game.rolling) status = t.rolling
  else if (editing) {
    status = t.edit
    feedback = session.note ? t[session.note] : selected !== null ? t.replace : t.editing
  } else if (gesture === 'call') {
    status = t.callKey
    feedback = t.select
  } else if (gesture === 'move') {
    status = t.move
    feedback = match?.hand === 'head' ? t.behindOnly : t.placing
  } else if (gesture === 'stroke') status = session.stroke.pull >= 7 ? t.push : t.pull
  else if (gesture === 'spin') {
    status = t.spin
    if (mask) feedback = t.railLimit
  } else if (gesture === 'zoom') status = t.zoom
  else if (session.free) {
    status = t.look
    feedback = t.observe
  } else if (match?.safety) feedback = t.safeReady
  else if (match) {
    const rule = match.breaking ? t.breakReady : match.hand === 'head' ? t.behindOnly :
      match.hand ? t.hand : match.result ? t[match.result] : ''
    feedback = [rule, match.breaking ? '' : t.needCall].filter(Boolean).join(' · ')
  } else if (game.result) feedback = t[game.result]
  else if (state === 'playing' && !game.shots && !session.fine) status = t.escape

  if (aiming && ball !== null && pocket !== null) {
    const label = automatic ? t.autoCall : t.called
    const hint = match?.hand === 'head' ? t.behindOnly : match?.hand ? t.hand : t.changeCall
    feedback = `${label} · ${ball} → ${t.pocket} ${pocket + 1} · ${hint}`
  }

  const speed = game.speed ? ` · ${game.speed.toFixed(2)} m/s` : ''
  write(element('stats'), `${t.shots} ${game.shots} · ${t.remaining} ${numbers.length - count}${speed}`)
  write(element('status'), status)
  if (session.note && state === 'playing') feedback = t[session.note]
  if (session.blocked) feedback = match?.hand === 'head' ? t.behindOnly : t.blocked
  write(element('feedback'), feedback)

  const target = !game.rolling && !editing && ball !== null ? view.project(game.balls[ball]!, 2.6 * radius) : null
  const called = !game.rolling && !editing && pocket !== null ? view.project(pockets[pocket]!, 0.094) : null
  if (target && session.overhead) target.y -= innerHeight * 0.031
  if (called && session.overhead) called.y -= innerHeight * 0.045

  mark('target', target)
  mark('pocket', called)
  mark('cursor', picking && (session.candidate || gesture === 'call') ? session.cursor : null)
  element('cursor').classList.toggle('invalid', session.blocked)
}
