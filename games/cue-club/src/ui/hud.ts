import type { Language } from '@tatogames/platform'

import { title } from '../../game.json'
import { remaining } from '../rules/eight-ball.ts'
import { words } from './locale.ts'
import type { Match } from '../gameplay/match.ts'
import { paints, snookerPaints } from '../render/materials.ts'
import { lowestBall } from '../rules/nine-ball.ts'
import { clearOfObstacles, maxSpin, minimumTop, type Ball } from '../simulation/physics.ts'
import { layoutKey, profile } from '../profile.ts'
import type { Session } from '../gameplay/session.ts'
import { redsLeft, valueOf, type Colour } from '../rules/snooker-table.ts'
import { circleTop, resolveAim } from '../simulation/stroke.ts'
import type { Table } from '../simulation/table.ts'
import type { View } from '../render/view.ts'

export const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!
export const languages = document.querySelectorAll<HTMLButtonElement>('.languages button')
const element = (id: string) => document.getElementById(id)!
const enter = button('enter').querySelector('span')!
const rack = element('rack')

const colourNames = ['red', 'yellow', 'green', 'brown', 'blue', 'pink', 'black'] as const

export const numbers = Array.from({ length: 21 }, (_, i) => {
  const number = document.createElement('button')
  const label = document.createElement('span')
  const value = i < 15 ? i + 1 : valueOf(i + 1)
  label.textContent = String(value)
  number.className = i >= 8 && i < 15 ? 'ball stripe' : 'ball'
  const paint = i >= 15 ? snookerPaints[value] : paints[value > 8 ? value - 8 : value]
  number.style.setProperty('--color', paint!)
  number.append(label)
  rack.append(number)
  return number
})

function write(item: Element, text: string) {
  if (item.textContent !== text) item.textContent = text
}

function toggleTool(id: string, active: boolean, label: string) {
  const tool = button(id)
  tool.setAttribute('aria-pressed', String(active))
  tool.setAttribute('aria-label', label)
  tool.title = label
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
function spinMask(balls: Ball[], angle: number, table: Table) {
  const cue = balls[0]!
  if (clearOfObstacles(cue, table, balls)) return ''

  const steps = 64
  const heights: number[] = []
  let blocked = false
  for (let i = 0; i <= steps; i++) {
    const side = maxSpin * (2 * i / steps - 1)
    const top = minimumTop(cue, angle, side, table, balls)
    if (top > -circleTop(side)) blocked = true
    heights.push(top)
  }

  if (!blocked) return ''
  const edge = heights.map((top, i) => `${100 * i / steps}% ${(50 - 50 * top / maxSpin).toFixed(2)}%`)
  return `polygon(0% 100%, ${edge.join(',')}, 100% 100%)`
}

function score(match: Match, language: Language) {
  const t = words[language]
  const { options, winner, frame } = match
  const nine = match.discipline === 'nine'
  const names = options.computer
    ? [options.names[0] || t.you, `${t.ai} · ${t[options.computer.difficulty]}`] as const
    : [options.names[0] || t.one, options.names[1] || t.two] as const
  const rackNo = match.score[0] + match.score[1] + (winner === null ? 1 : 0)
  write(element('rackNo'), (frame ? t.frameNo : t.rackNo).replace('{n}', String(rackNo)))
  const single = frame ? t.singleFrame : t.single
  write(element('race'), options.raceTo === 1 ? single : options.raceTo === 3 ? t.three : t.five)
  write(element('scoreLabel'), frame ? t.frames : t.score)
  write(element('shotsLabel'), frame ? t.points : t.shots)
  write(element('madeLabel'), frame ? t.highBreak : nine ? t.pots : t.callsMade)
  element('frameInfo').hidden = !frame
  if (frame) {
    const balls = match.rolling ? match.previous!.balls : match.balls
    write(element('run'), String(frame.run))
    write(element('gap'), String(Math.abs(frame.points[0] - frame.points[1])))
    write(element('left'), String(frame.remaining(balls)))
  }

  for (const player of [0, 1] as const) {
    const group = match.groupFor(player)
    const streak = match.foulRun[player]
    let label = t.openTable
    if (frame) label = `${t.frames} ${match.score[player]} · ${t.highBreak} ${match.stats[player].high}`
    else if (nine) label = streak === 2 ? t.onTwo : t.foulRun.replace('{n}', String(streak))
    else if (group) {
      const left = remaining(match.balls, group)
      label = !left && winner === null ? t.onEight : `${t[group]} · ${t.remaining} ${left}`
    }

    const seat = element(`seat${player}`)
    seat.setAttribute('aria-current', String((winner ?? match.turn) === player))
    seat.classList.toggle('warning', nine && streak >= 2)
    write(element(`player${player}`), names[player])
    write(element(`group${player}`), label)
    write(element(`score${player}`), String(frame ? frame.points[player] : match.score[player]))

    if (winner !== null) {
      const { shots, made, high, fouls } = match.stats[player]
      const values = [names[player], match.score[player], frame ? frame.points[player] : shots, frame ? high : made, fouls]
      const cells = element(`row${player}`).children
      values.forEach((value, index) => write(cells[index]!, String(value)))
    }
  }

  displayClock(match)
  return names
}

export function displayClock(match: Match) {
  const clock = element('clock')
  clock.hidden = !match.options.seconds || !match.active || match.rolling
  clock.classList.toggle('urgent', match.secondsLeft <= 10)
  write(clock, `${Math.ceil(match.secondsLeft)}s`)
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

function snookerHint(match: Match, language: Language) {
  const frame = match.frame!
  const t = words[language]
  const target = frame.target(match.balls, match.shotAim())
  const hints = []
  if (frame.misses >= 2) hints.push(t.missWarning)
  else if (frame.misses && match.options.computer) hints.push(t.aiReplace)
  if (frame.decider) hints.push(t.decider)

  if (match.breaking) hints.push(t.breakD)
  else if (target) {
    const value = valueOf(target)
    const name = t[colourNames[value - 1]!]
    if (frame.freeBall && frame.nomination) {
      const points = typeof frame.on === 'number' ? valueOf(frame.on) : 1
      hints.push(`${t.freeBall} · ${name} → ${points}`, t.clearColour)
    } else {
      const label = frame.on !== 'colour' ? t.ballOn : frame.nomination ? t.called : t.autoCall
      hints.push(`${label} · ${name} ${value}`)
      if (frame.on === 'colour') hints.push(frame.nomination ? t.clearColour : t.changeCall)
    }
  } else if (frame.on === 'colour') hints.push(t.needColour)
  else hints.push(`${t.ballOn} · ${t.red} 1`)

  if (frame.freeBall && !frame.nomination) hints.push(t.chooseFree)
  if (match.hand) hints.push(t.placeD)
  return hints.join(' · ')
}

function computerHint(match: Match, session: Session, colour: Colour | null, language: Language) {
  const t = words[language]
  const { frame, call } = match
  if (match.decision) {
    let ruling = ''
    if (frame?.decision === 'black') ruling = t.decider
    else if (frame?.decision === 'foul' && match.result) {
      ruling = `${t[match.result]} ${t.penalty.replace('{n}', String(frame.penalty))}`
    }

    const choice = session.computer.choice
    if (!choice) return ruling
    const actions = {
      replace: t.aiReplace, accept: t.aiAccept, passBack: t.aiPass,
      spot: t.aiSpot, takeBreak: t.aiBreak, giveBreak: t.aiPass,
    }
    return [ruling, actions[choice]].filter(Boolean).join(' · ')
  }
  if (frame) {
    if (colour) {
      const value = valueOf(colour)
      const name = t[colourNames[value - 1]!]
      if (frame.freeBall && frame.nomination) {
        const points = typeof frame.on === 'number' ? valueOf(frame.on) : 1
        return `${t.freeBall} · ${name} → ${points}`
      }
      return `${frame.nomination ? t.aiCall : t.ballOn} · ${name} ${value}`
    }
    return frame.on === 'red' ? `${t.ballOn} · ${t.red} 1` : ''
  }
  if (match.safety) return t.aiSafety
  if (call.ball !== null && call.pocket !== null) return `${t.aiCall} ${call.ball} → ${t.pocket} ${call.pocket + 1}`
  if (session.computer.pushing || match.pushOut === 'declared') return t.aiPush
  return match.hand && match.result ? t[match.result] : ''
}

function menu(session: Session, language: Language) {
  const { match, state } = session
  const t = words[language]
  const nine = session.game.discipline === 'nine'
  const snooker = session.game.table.snooker
  document.body.toggleAttribute('data-match', !!match)
  document.body.toggleAttribute('data-nine', nine)
  document.body.toggleAttribute('data-snooker', snooker)
  document.body.toggleAttribute('data-overhead', session.overhead)
  document.body.toggleAttribute('data-watching', !!match?.computerTurn)
  element('prompt').hidden = state === 'playing' || state === 'edit'
  element('turnInfo').hidden = element('matchMenu').hidden = element('scoreboard').hidden = !match
  element('disciplines').hidden = element('firstShot').hidden = button('versus').hidden = !!match
  button('computer').hidden = !!match
  element('spectateHelp').hidden = !match?.options.computer
  if (snooker) write(element('missRules'), match?.options.computer ? t.aiMissRules : t.missRules)
  button('eight').setAttribute('aria-pressed', String(!nine && !snooker))
  button('nine').setAttribute('aria-pressed', String(nine))
  button('snooker').setAttribute('aria-pressed', String(snooker))
  button('enter').hidden = !!match && !match.active && !match.computerTurn
  const practice = snooker ? t.snookerPractice : nine ? t.ninePractice : t.practice
  const versus = snooker ? t.snookerMatch : nine ? t.nineMatch : t.match
  const mode = snooker ? t.snooker : nine ? t.nineBall : t.eightBall
  write(element('subtitle'), match?.options.computer ? `${mode} · ${t.computer}` : match ? versus : practice)
  document.querySelector('canvas')!.setAttribute('aria-label', snooker ? t.snookerTable : t.table)
  write(element('single'), snooker ? t.singleFrame : t.single)
  write(element('resetLabel'), match ? t.restartMatch : t.reset)
  button('reset').setAttribute('aria-label', match ? t.restartMatch : t.reset)
  element('moveKey').hidden = !!match && !match.hand
  element('callKey').hidden = snooker ? !match?.active || !match.frame?.canNominate : nine || !!match?.breaking
  write(element('callLabel'), snooker ? t.nominate : t.callKey)
  button('pushOut').hidden = !match?.pushOut || match.computerTurn

  const choosing = !!match?.decision && !match.computerTurn
  const short = choosing && match.result === 'shortBreak'
  const offered = choosing && match.tableOffered
  button('accept').hidden = !short && !offered
  button('passBack').hidden = !offered
  button('replace').hidden = !offered || !match.frame?.replay
  write(button('accept'), snooker ? t.acceptFrame : t.accept)
  write(button('passBack'), match?.frame?.decision === 'foul' ? t.askAgain : t.passBack)
  button('giveBreak').hidden = !short
  button('spot').hidden = !choosing || match.discipline !== 'eight' || short
  button('takeBreak').hidden = !choosing || match.discipline !== 'eight'
  element('breakdown').hidden = !match || match.winner === null
  button('nextRack').hidden = !match || match.winner === null || match.finished
  button('rematch').hidden = !match?.finished
  if (!match) {
    element('clock').hidden = true
    write(enter, state === 'ready' ? t.enter : t.resume)
    return
  }

  const names = score(match, language)
  write(button('concede'), snooker ? t.concedeFrame : t.concede)
  write(button('nextRack'), snooker ? t.nextFrame : t.nextRack)
  button('concede').hidden = !match.active || match.rolling
  button('safety').hidden = match.computerTurn
  button('safety').disabled = state !== 'playing' || match.computerTurn || match.breaking || match.rolling
  button('safety').setAttribute('aria-pressed', String(match.safety))
  button('pushOut').disabled = state !== 'playing' || match.computerTurn || match.rolling || !!session.free
  button('pushOut').setAttribute('aria-pressed', String(match.pushOut === 'declared'))
  write(enter, state === 'paused' ? t.resumeMatch : t.startTurn)

  if (state === 'playing') return
  const title = match.finished ? t.matchWon : match.winner !== null ? (snooker ? t.frameWon : t.rackWon) :
    state === 'paused' ? t.pause : match.tableOffered ? t.tableChoice : match.decision ? t.choose : t.turn
  write(element('turnTitle'), `${names[match.winner ?? match.turn]} · ${title}`)
  let ruling = match.result ? t[match.result] : ''
  if (match.spottedNine) ruling += ` ${t.nineSpotted}`
  if (match.options.computer && match.result === 'conceded') ruling = snooker ? t.youGaveFrame : t.gaveRack
  else if (snooker && match.result === 'conceded') ruling = t.gaveFrame
  else if (match.options.computer && match.result === 'threeFouls' && match.winner === 1) ruling = t.yourFouls
  else if (match.computerTurn && match.decision) ruling = t.aiChoosing
  else if (match.frame?.penalty && match.result) ruling += ` ${t.penalty.replace('{n}', String(match.frame.penalty))}`
  write(element('ruling'), ruling)
  let hint = ''
  if (match.winner !== null && !match.finished) hint = `${t.nextBreak} · ${names[match.nextBreaker]}`
  else if (match.computerTurn) hint = t.watching
  else if (match.frame?.decision === 'foul' && match.frame.freeBall) hint = t.chooseFree
  else if (match.frame && match.active && !match.rolling) hint = snookerHint(match, language)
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
  const aiming = state === 'playing' && !game.rolling && !session.free && !match?.computerTurn &&
    (gesture === 'aim' || gesture === 'stroke')
  const automatic = aiming && (match || !game.result) ? game.automaticCall : null
  const { ball, pocket } = gesture === 'call' ? session.draft : automatic ?? game.call
  const { radius, pockets, snooker } = game.table
  const nine = game.discipline === 'nine'
  const lowest = nine && !game.rolling && (!match || match.winner === null) && match?.pushOut !== 'declared'
    ? lowestBall(game.balls) : null
  const frame = match?.frame
  const colour = frame && !game.rolling && match.active
    ? match.computerTurn ? frame.nomination ?? (typeof frame.on === 'number' ? frame.on : null)
      : frame.target(game.balls, game.shotAim())
    : null
  const targetId = colour ?? lowest ?? ball
  const picking = gesture === 'call' || gesture === 'move' || (editing && selected !== null)

  menu(session, language)
  button('undo').disabled = !game.previous
  button('edit').disabled = game.rolling
  button('load').disabled = !profile[layoutKey()]
  button('top').setAttribute('aria-pressed', String(match?.computerTurn ? session.spectatorTop : session.top))
  toggleTool('sound', profile.sound, profile.sound ? t.mute : t.unmute)
  const full = !!document.fullscreenElement
  toggleTool('fullscreen', full, full ? t.exitFullscreen : t.fullscreen)

  let count = 0
  const reds = snooker ? redsLeft(game.balls) : 0
  numbers.forEach((node, i) => {
    const object = game.balls[i + 1]
    node.hidden = !object || (snooker && i > 0 && i < 15)
    if (!object) return
    if (object.pocket !== null) count++
    if (node.hidden) return

    const red = snooker && i === 0
    const out = red ? !reds : object.pocket !== null
    if (i === 0) write(node.firstElementChild!, red ? `× ${reds}` : '1')
    if (snooker) {
      const value = valueOf(object.id)
      const label = red ? t.redsLeft.replace('{n}', String(reds)) : `${t[colourNames[value - 1]!]} ${value}`
      node.setAttribute('aria-label', label)
      node.title = label
    } else {
      node.removeAttribute('aria-label')
      node.removeAttribute('title')
    }

    node.tabIndex = editing ? 0 : -1
    node.classList.toggle('out', out)
    const redOn = editing ? !!selected && selected <= 15 : frame?.on === 'red' && !colour && !game.rolling
    node.classList.toggle('selected', red ? !!redOn : (editing ? selected : targetId) === i + 1)
  })

  const layout = session.placementPreview ?? game.shotBalls
  const tip = resolveAim(layout, layout[0]!, game.aim, game.table)
  const mask = spinMask(layout, tip.angle, game.table)
  element('spin').hidden = gesture !== 'spin'
  document.body.style.setProperty('--tip-x', `${50 + tip.side * 50}%`)
  document.body.style.setProperty('--tip-y', `${50 - tip.top * 50}%`)
  document.body.style.setProperty('--spin-mask', mask)

  let status = session.fine ? t.fine : match?.options.computer ? t.yourShot : t.aim
  let feedback = ''

  if (state === 'handoff' && match) {
    if (match.options.computer && match.winner === 1) status = match.finished ? t.aiWon : snooker ? t.aiFrame : t.aiRack
    else status = match.finished ? t.matchWon : match.winner !== null ? (snooker ? t.frameWon : t.rackWon) :
      match.tableOffered ? t.tableChoice : match.decision ? t.choose : t.turn
  } else if (state === 'paused') status = t.pause
  else if (match?.computerTurn) {
    status = game.rolling ? t.rolling : match.decision ? t.aiChoosing : session.computer.thinking ? t.thinking : t.liningUp
    const rule = computerHint(match, session, colour, language)
    feedback = match.decision ? rule : [rule, t.watching].filter(Boolean).join(' · ')
  } else if (game.rolling) status = t.rolling
  else if (editing) {
    status = t.edit
    feedback = session.note ? t[session.note] : selected !== null ? t.replace : snooker ? t.snookerEditing : t.editing
  } else if (gesture === 'call') {
    status = snooker ? t.nominate : t.callKey
    feedback = snooker ? t.colourSelect : t.select
  } else if (gesture === 'move') {
    status = t.move
    feedback = match?.hand === 'd' ? t.insideD : match?.hand === 'head' ? t.behindOnly : t.placing
  } else if (gesture === 'stroke') status = session.stroke.pull >= 7 ? t.push : t.pull
  else if (gesture === 'elevate') {
    status = t.elevation
    feedback = snooker ? t.raiseHint : t.raisePoolHint
  } else if (gesture === 'spin') {
    status = t.spin
    if (mask) feedback = t.tipLimit
  } else if (gesture === 'zoom') status = t.zoom
  else if (session.free) {
    status = t.look
    feedback = t.observe
  } else if (frame && match) feedback = snookerHint(match, language)
  else if (nine && match) {
    feedback = nineHint(match, language)
    if (match.options.computer && match.hand && match.result) feedback = `${t[match.result]} · ${feedback}`
  } else if (nine && lowest !== null && !game.result && state === 'playing') {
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
  if (state === 'playing' && !game.rolling && !session.free && (game.aim.elevation || gesture === 'elevate')) {
    status += ` · ${Math.round(tip.elevation * 180 / Math.PI)}°`
  }
  write(element('stats'), `${t.shots} ${game.shots} · ${t.remaining} ${game.balls.length - 1 - count}${speed}`)
  write(element('status'), status)
  if (session.note && state === 'playing') feedback = t[session.note]
  if (session.blocked) feedback = t[session.placementError]
  write(element('feedback'), feedback)

  const target = !game.rolling && !editing && targetId !== null ? view.project(game.balls[targetId]!, 2.6 * radius) : null
  const called = !game.rolling && !editing && pocket !== null ? view.project(pockets[pocket]!, 0.094) : null
  if (target && session.overhead) target.y -= innerHeight * 0.031
  if (called && session.overhead) called.y -= innerHeight * 0.045

  mark('target', session.guide?.target.id === targetId ? null : target)
  mark('pocket', called)
  mark('cursor', picking && (session.candidate || gesture === 'call') ? session.cursor : null)
  element('cursor').classList.toggle('invalid', session.blocked)
}
