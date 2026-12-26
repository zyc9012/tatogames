import type { Cue, Match } from '../simulation/match.ts'
import type { Stats } from '../simulation/player.ts'
import { handOffer } from '../simulation/handling.ts'
import { stance } from '../simulation/attacks.ts'
import { offered } from '../simulation/shooting.ts'
import { themes } from '../render/themes.ts'
import type { TeamId } from '../simulation/roster.ts'
import type { Words } from './locale.ts'

const element = (id: string) => document.getElementById(id)!
const sides = [document.querySelector<HTMLElement>('.side.home')!, document.querySelector<HTMLElement>('.side.away')!] as const
const clock = element('clock')
const call = element('call')
const count = element('count')
const gauge = element('gauge')
const finder = element('finder')
const order = element('order')
const planNames = document.querySelectorAll<HTMLElement>('[data-plan]')
const hints = {
  pass: document.querySelectorAll<HTMLElement>('[data-action="pass"]'),
  shoot: document.querySelectorAll<HTMLElement>('[data-action="shoot"]'),
  shove: document.querySelectorAll<HTMLElement>('[data-action="shove"]'),
}

const columns = ['points', 'dunks', 'threes', 'assists', 'boards', 'steals', 'blocks'] as const satisfies readonly (keyof Stats)[]

function set(target: Element, text: string) {
  if (target.textContent !== text) target.textContent = text
}

// The team's emblem, to go beside its name.
export function badge(team: TeamId) {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('aria-hidden', 'true')
  icon.setAttribute('class', 'badge')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', themes[team].emblem)
  path.setAttribute('fill', themes[team].badge)
  icon.append(path)
  return icon
}

export const time = (seconds: number) => {
  const whole = Math.ceil(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

// The teammate's plan on screen, and when its label over their head goes away again (ms).
let shown: string | null = null
let orderUntil = 0

export function clearHud() {
  call.replaceChildren()
  count.textContent = ''
  gauge.hidden = finder.hidden = order.hidden = true
  shown = null
  element('announce').textContent = ''
}

function flash(text: string, tone: string) {
  const line = document.createElement('span')
  line.textContent = text
  line.className = tone
  line.addEventListener('animationend', () => line.remove())
  call.append(line)
  // Two lines at most, so a flurry of play never covers the court.
  while (call.childElementCount > 2) call.firstElementChild!.remove()
}

// Which side of the match a call is good news for sets its color and its shape.
const toneOf = (match: Match, side: number) => !match.human || side === 0 ? 'ours' : 'theirs'

// The dunk that is about to score, until its points are known.
let slam: { call: string; size: string } | null = null

// Shows a short call for the plays worth shouting about.
export function announce(cue: Cue, match: Match, t: Words) {
  const { calls } = t
  const { player } = cue

  switch (cue.type) {
    case 'shoot': {
      if (!match.human || player?.index !== match.control || !match.shot) break
      const { late } = match.shot
      if (Math.abs(late) < player.knack) flash(t.perfect, 'perfect')
      else if (Math.abs(late) > 0.1) flash(late < 0 ? t.early : t.late, 'hint')
      break
    }
    case 'dunk': slam = { call: cue.power ? calls.oop : calls.dunk, size: '' }; break
    case 'cannonball': slam = { call: calls.cannonball, size: ' big' }; break
    case 'score': {
      const side = cue.power
      const dunk = player?.action === 'hang' ? slam : null
      slam = null
      flash(`${dunk?.call ?? (cue.far ? calls.three : calls.basket)} +${cue.points}`, `${toneOf(match, side)}${dunk?.size ?? ''}`)
      const team = side === 0 ? match.home : match.away
      element('announce').textContent = t.scored(player ? t.players[player.traits.id] : t.teams[team], cue.points, ...match.score)
      break
    }
    case 'stack': {
      const team = cue.power === 0 ? match.home : match.away
      flash(`${t.stacked(cue.hoops)} +${cue.points}`, `${toneOf(match, cue.power)}${cue.hoops > 2 ? ' big' : ''}`)
      element('announce').textContent = t.scored(player ? t.players[player.traits.id] : t.teams[team], cue.points, ...match.score)
      break
    }
    case 'block': flash(calls.block, toneOf(match, player!.side)); break
    case 'ankles': flash(calls.ankles, toneOf(match, player!.side)); break
    case 'slam': flash(calls.slam, toneOf(match, player!.side === 0 ? 1 : 0)); break
    case 'steal': flash(calls.steal, toneOf(match, player!.side)); break
    case 'skill': if (player!.traits.skill !== 'cannonball') flash(`${t.skills[player!.traits.skill]}!`, toneOf(match, player!.side)); break
    case 'toss': if (match.human && player?.index === match.control && cue.power) flash(t.perfect, 'perfect'); break
    case 'loose': flash(calls.loose, 'hint'); break
    case 'hung': case 'stolen': {
      const team = cue.power === 0 ? match.home : match.away
      flash(calls[cue.type], toneOf(match, cue.power))
      element('announce').textContent = `${calls[cue.type]} ${t.hoops(t.teams[team], cue.points)}`
      break
    }
    case 'gurgle': flash(calls.drain, 'hint'); break
    case 'stir': case 'bell': case 'rattle': case 'chime': flash(calls[cue.type], 'hint'); break
    case 'limelight': flash(calls.limelight, 'perfect'); break
    case 'shush': flash(match.human && cue.power === 0 ? calls.shush : calls.dark, 'perfect'); break
    // Both ends sprout together, and once is enough.
    case 'sprout': if (cue.x > 0) flash(calls.sprout, 'hint'); break
    case 'slip': flash(calls.slip, toneOf(match, player!.side === 0 ? 1 : 0)); break
    case 'incoming': flash(t.props[cue.prop!], 'hint'); break
    case 'prick': flash(calls.prick, toneOf(match, player!.side === 0 ? 1 : 0)); break
    case 'fling': flash(calls.fling, toneOf(match, player!.side)); break
    case 'ringed': flash(calls.ringed, toneOf(match, player!.side === 0 ? 1 : 0)); break
    // `power` is the side that scores in the hoop, so it is bad news for them.
    case 'plugged': flash(calls.plugged, toneOf(match, cue.power === 0 ? 1 : 0)); break
    case 'wreck': flash(calls.wreck, 'hint'); break
    case 'overtime': flash(calls.overtime, 'perfect big'); break
    case 'half': flash(t.interval, 'perfect big'); break
  }
}

export function updateHud(match: Match, t: Words, project: (x: number, y: number, z: number) => { x: number; y: number }) {
  match.score.forEach((points, i) => {
    const side = sides[i]!
    const team = i === 0 ? match.home : match.away
    side.style.setProperty('--team', themes[team].ink)
    set(side.querySelector('.name')!, t.teams[team])
    set(side.querySelector('.score')!, String(points))

    const hoops = side.querySelector<HTMLElement>('.hoops')!
    const count = String(match.stack(i as 0 | 1).length)
    if (hoops.dataset.count !== count) {
      hoops.dataset.count = count
      hoops.setAttribute('aria-label', t.hoops(t.teams[team], Number(count)))
    }
  })

  set(clock, match.overtime ? t.overtime : time(match.clock))
  clock.classList.toggle('last', !match.overtime && match.clock <= 10)
  clock.classList.toggle('overtime', match.overtime)
  set(element('half'), match.overtime ? '' : t.halves[match.half - 1]!)
  element('rule').hidden = match.twist === null
  if (match.twist) set(element('rule'), t.twists[match.twist][0])

  const left = Math.ceil(-match.time)
  set(count, match.time < 0 ? String(left) : match.time < 0.7 ? t.go : '')

  // The three action buttons do different jobs with and without the ball.
  const me = match.players[match.control]!
  const top = me.below ? me : me.above
  const holding = match.holder === me
  const offer = offered(match, me)
  const labels = top
    ? { pass: t.hopDown, shoot: match.holder === top ? t.shoot : t.jump, shove: t.fling }
    : holding
    ? { pass: t.pass, shoot: offer === 'skill' ? t.skills[me.traits.skill] : t[offer], shove: me.ride ? t.boost : me.y > 0.02 ? t.airJump : t.spin }
    : me.ring
      ? { pass: t.wriggle, shoot: t.wriggle, shove: t.wriggle }
    : me.action === 'grab'
      ? { pass: t.pull, shoot: t.climb, shove: t.fight }
      : {
        pass: t[handOffer(match, me)], shoot: me.hoop || me.prop ? t.throw : me.y > 0.02 ? t.airJump : t.jump,
        shove: me.ride ? t.boost : t.attacks[me.traits.attacks[stance(me)]],
      }
  for (const [action, items] of Object.entries(hints)) {
    for (const item of items) set(item, labels[action as keyof typeof labels])
  }
  document.body.classList.toggle('primed', holding && !top && offer === 'skill')

  // Calling only does something while the teammate has the ball.
  const calling = !holding && !me.ring && me.action !== 'grab' && handOffer(match, me) === 'call'
  const open = calling && match.holder === match.mate(me)
  document.body.classList.toggle('callable', open)
  document.body.classList.toggle('quiet-pass', calling && !open)

  // A new plan shows over the teammate's head for a moment.
  for (const name of planNames) set(name, t.plans[match.plan])
  if (match.plan !== shown) {
    if (shown !== null) orderUntil = performance.now() + 1600
    shown = match.plan
  }
  order.hidden = performance.now() > orderUntil || match.stopped
  if (!order.hidden) {
    const mate = match.mate(me)
    const head = project(mate.x, mate.y + mate.traits.height * 1.2, mate.z)
    set(order, t.plans[match.plan])
    const half = order.offsetWidth / 2 + 8
    order.style.translate = `${Math.round(Math.min(innerWidth - half, Math.max(half, head.x)))}px ${Math.round(head.y)}px`
  }

  // The camera stays with the person, so point at the ball if it leaves the screen.
  const at = project(match.ball.x, match.ball.y, match.ball.z)
  const edge = Math.min(innerWidth - 26, Math.max(26, at.x))
  finder.hidden = Math.abs(edge - at.x) < 14
  if (!finder.hidden) {
    finder.style.translate = `${Math.round(edge)}px ${Math.round(Math.min(innerHeight * 0.7, Math.max(innerHeight * 0.24, at.y)))}px`
    finder.classList.toggle('left', at.x < edge)
  }

  // A jump-shot gauge beside the shooter: the marker climbs through the bright band at the top of the jump.
  const shooting = match.human && (holding || me.hoop || me.prop) && me.action === 'shoot'
  gauge.hidden = !shooting
  if (!shooting) return
  const { x, y } = project(me.x, me.y + me.traits.height * 0.75, me.z)
  gauge.style.translate = `${Math.round(x)}px ${Math.round(y)}px`
  gauge.style.setProperty('--at', String(Math.min(1, me.t / (me.peak * 1.75))))
  gauge.style.setProperty('--from', String((me.peak - me.knack) / (me.peak * 1.75)))
  gauge.style.setProperty('--band', String(2 * me.knack / (me.peak * 1.75)))
}

// Everything a player did, weighed roughly by how much each play is worth.
const impact = ({ points, assists, boards, steals, blocks }: Stats) => points + assists * 1.5 + boards + steals * 1.2 + blocks * 1.8

export function showResults(match: Match, t: Words, newBest: boolean) {
  const [homeTeam, homeScore, awayScore, awayTeam] = document.querySelectorAll('.final span, .final b')
  set(homeTeam!, t.teams[match.home])
  set(homeScore!, String(match.score[0]))
  set(awayScore!, String(match.score[1]))
  set(awayTeam!, t.teams[match.away])
  set(element('margin'), newBest ? t.newBest : '')
  element('margin').hidden = !newBest
  element('rehung').hidden = !match.interval
  set(element('rehung'), match.twist === 'stay' ? t.stayed : t.rehung)

  const table = document.querySelector('#results table')!
  const heads = document.createElement('tr')
  heads.append(...(['player', ...columns] as const).map(name => {
    const cell = document.createElement('th')
    cell.scope = 'col'
    cell.textContent = t.table[name]
    if (name !== 'player') cell.title = t.full[name]
    return cell
  }))
  table.querySelector('thead')!.replaceChildren(heads)

  const star = [...match.players, ...match.bench].reduce((a, b) => impact(b.stats) > impact(a.stats) ? b : a)
  const [home, away] = [0, 1].map(side => match.players.filter(player => player.side === side))
  table.querySelector('tbody')!.replaceChildren(...[...home!, ...match.bench, ...away!].map(player => {
    const row = document.createElement('tr')
    const name = document.createElement('th')
    name.scope = 'row'
    name.append(badge(player.side === 0 ? match.home : match.away), t.players[player.traits.id])
    if (player === star) {
      const badge = document.createElement('span')
      badge.className = 'star'
      badge.textContent = '★'
      badge.title = t.best
      badge.setAttribute('role', 'img')
      badge.setAttribute('aria-label', t.best)
      name.append(badge)
    }

    row.append(name, ...columns.map(column => {
      const cell = document.createElement('td')
      cell.textContent = String(player.stats[column])
      return cell
    }))
    return row
  }))
}
