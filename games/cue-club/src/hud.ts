import type { Language } from '@tatogames/platform'

import { title } from '../game.json'
import { remaining } from './eight-ball.ts'
import { words } from './locale.ts'
import type { Match } from './match.ts'
import { paints } from './materials.ts'
import { lowestBall } from './nine-ball.ts'
import { maxSpin, minimumTop } from './physics.ts'
import { layoutKey, profile } from './profile.ts'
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
  const nine = match.discipline === 'nine'
  const names = [options.names[0] || t.one, options.names[1] || t.two] as const
  const rackNo = match.score[0] + match.score[1] + (winner === null ? 1 : 0)
  write(element('rackNo'), t.rackNo.replace('{n}', String(rackNo)))
  write(element('race'), options.raceTo === 1 ? t.single : options.raceTo === 3 ? t.three : t.five)
  write(element('madeLabel'), nine ? t.pots : t.callsMade)

  for (const player of [0, 1] as const) {
    const group = match.groupFor(player)
    const streak = match.foulRun[player]
    let label = t.openTable
    if (nine) label = streak === 2 ? t.onTwo : t.foulRun.replace('{n}', String(streak))
    else if (group) {
      const left = remaining(match.balls, group)
      label = !left && winner === null ? t.onEight : `${t[group]} · ${t.remaining} ${left}`
    }

    const seat = element(`seat${player}`)
    seat.setAttribute('aria-current', String((winner ?? match.turn) === player))
    seat.classList.toggle('warning', nine && streak >= 2)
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

function nineHint(match: Match, language: Language) {
  const t = words[language]
  const hints = []
  if (match.foulRun[match.turn] === 2) hints.push(t.twoWarning)
  if (match.breaking) hints.push(t.nineBreak)
  else if (match.pushOut === 'declared') hints.push(t.pushReady)
  else {
    if (match.result === 'ninePot') hints.push(t.ninePot)
    hints.push(t.hitFirst.replace('{n}', String(lowestBall(match.balls))))
    if (match.pushOut) hints.push(t.pushAvailable)
    if (match.hand) hints.push(t.hand)
  }
  return hints.join(' · ')
}

function menu(session: Session, language: Language) {
  const { match, state } = session
  const t = words[language]
  const nine = session.game.discipline === 'nine'
  document.body.toggleAttribute('data-match', !!match)
  document.body.toggleAttribute('data-nine', nine)
  document.body.toggleAttribute('data-overhead', session.overhead)
  element('prompt').hidden = state === 'playing' || state === 'edit'
  element('turnInfo').hidden = element('matchMenu').hidden = element('scoreboard').hidden = !match
  element('disciplines').hidden = element('firstShot').hidden = button('versus').hidden = !!match
  button('eight').setAttribute('aria-pressed', String(!nine))
  button('nine').setAttribute('aria-pressed', String(nine))
  button('enter').hidden = !!match && !match.active
  write(element('subtitle'), nine ? (match ? t.nineMatch : t.ninePractice) : (match ? t.match : t.practice))
  write(element('setupTitle'), `${nine ? t.nineBall : t.eightBall} · ${t.versus}`)
  write(element('resetLabel'), match ? t.restartMatch : t.reset)
  button('reset').setAttribute('aria-label', match ? t.restartMatch : t.reset)
  element('moveKey').hidden = !!match && !match.hand
  element('callKey').hidden = nine || !!match?.breaking
  button('pushOut').hidden = !match?.pushOut

  const short = match?.result === 'shortBreak'
  button('accept').hidden = !short && !match?.tableOffered
  button('passBack').hidden = !match?.tableOffered
  button('giveBreak').hidden = !short
  button('spot').hidden = nine || !match?.decision || short
  button('takeBreak').hidden = nine || !match?.decision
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
  button('pushOut').disabled = state !== 'playing' || match.rolling || !!session.free
  button('pushOut').setAttribute('aria-pressed', String(match.pushOut === 'declared'))
  write(enter, state === 'paused' ? t.resumeMatch : t.startTurn)

  if (state === 'playing') return
  const title = match.finished ? t.matchWon : match.winner !== null ? t.rackWon :
    match.tableOffered ? t.tableChoice : match.decision ? t.choose : state === 'paused' ? t.pause : t.turn
  write(element('turnTitle'), `${names[match.winner ?? match.turn]} · ${title}`)
  const ruling = match.result ? t[match.result] : ''
  write(element('ruling'), match.spottedNine ? `${ruling} ${t.nineSpotted}` : ruling)
  let hint = ''
  if (match.winner !== null && !match.finished) hint = `${t.nextBreak} · ${names[match.nextBreaker]}`
  else if (match.active && !match.rolling) {
    hint = nine ? nineHint(match, language) : match.breaking ? t.breakReady : match.hand === 'head' ? t.behindOnly :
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
  const nine = game.discipline === 'nine'
  const lowest = nine && !game.rolling && (!match || match.winner === null) && match?.pushOut !== 'declared'
    ? lowestBall(game.balls) : null
  const targetId = lowest ?? ball
  const picking = gesture === 'call' || gesture === 'move' || (editing && selected !== null)

  menu(session, language)
  button('undo').disabled = !game.previous
  button('edit').disabled = game.rolling
  button('load').disabled = !profile[layoutKey()]
  button('top').setAttribute('aria-pressed', String(session.top))
  button('sound').setAttribute('aria-pressed', String(profile.sound))
  button('sound').title = profile.sound ? t.mute : t.unmute
  button('sound').setAttribute('aria-label', button('sound').title)

  let count = 0
  numbers.forEach((node, i) => {
    const object = game.balls[i + 1]
    node.hidden = !object
    if (!object) return
    const out = object.pocket !== null
    if (out) count++
    node.tabIndex = editing ? 0 : -1
    node.classList.toggle('out', out)
    node.classList.toggle('selected', (editing ? selected : targetId) === i + 1)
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
    status = match.finished ? t.matchWon : match.winner !== null ? t.rackWon :
      match.tableOffered ? t.tableChoice : match.decision ? t.choose : t.turn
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
  } else if (nine && match) feedback = nineHint(match, language)
  else if (nine && lowest !== null && !game.result && state === 'playing') {
    feedback = t.lowest.replace('{n}', String(lowest))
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
  write(element('stats'), `${t.shots} ${game.shots} · ${t.remaining} ${game.balls.length - 1 - count}${speed}`)
  write(element('status'), status)
  if (session.note && state === 'playing') feedback = t[session.note]
  if (session.blocked) feedback = match?.hand === 'head' ? t.behindOnly : t.blocked
  write(element('feedback'), feedback)

  const target = !game.rolling && !editing && targetId !== null ? view.project(game.balls[targetId]!, 2.6 * radius) : null
  const called = !game.rolling && !editing && pocket !== null ? view.project(pockets[pocket]!, 0.094) : null
  if (target && session.overhead) target.y -= innerHeight * 0.031
  if (called && session.overhead) called.y -= innerHeight * 0.045

  mark('target', target)
  mark('pocket', called)
  mark('cursor', picking && (session.candidate || gesture === 'call') ? session.cursor : null)
  element('cursor').classList.toggle('invalid', session.blocked)
}
