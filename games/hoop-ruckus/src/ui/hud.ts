import type { Cue, Match } from '../simulation/match.ts'
import type { Side } from '../simulation/court.ts'
import type { Player, Stats } from '../simulation/player.ts'
import { handOffer } from '../simulation/handling.ts'
import { stance } from '../simulation/attacks.ts'
import { offered } from '../simulation/shooting.ts'
import { themes } from '../render/themes.ts'
import type { TeamId } from '../simulation/roster.ts'
import { boardOf, padCaps, type Device } from './devices.ts'
import { capFor, type Keys } from './keys.ts'
import type { Words } from './locale.ts'

const element = (id: string) => document.getElementById(id)!
const sides = [document.querySelector<HTMLElement>('.side.home')!, document.querySelector<HTMLElement>('.side.away')!] as const
const clock = element('clock')
const call = element('call')
const count = element('count')
const finder = element('finder')
const cards = element('cards')
const tags = element('tags')
// One shot gauge for each person, and one label for the plan of each side.
const gauges = [0, 1, 2, 3].map(() => {
  const gauge = document.createElement('div')
  gauge.className = 'gauge'
  gauge.append(document.createElement('i'), document.createElement('b'))
  element('gauges').append(gauge)
  return gauge
})
const orders = [0, 1].map(() => {
  const order = document.createElement('div')
  order.className = 'order'
  element('orders').append(order)
  return { order, shown: null as string | null, until: 0 }
})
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

// Whether more than one person is playing, which gives each of them a tag and a card.
let shared = false

// Clears the last match away.
export function clearHud() {
  call.replaceChildren()
  count.textContent = ''
  finder.hidden = true
  for (const gauge of gauges) gauge.hidden = true
  for (const label of orders) Object.assign(label, { shown: null, until: 0 })
  element('announce').textContent = ''
}

// Lays out a tag and a card for each of several people, with the keys they play with.
export function dealCards(devices: readonly Device[], keys: Keys, t: Words) {
  shared = devices.length > 1
  document.body.classList.toggle('shared', shared)
  tags.replaceChildren(...(shared ? devices : []).map((_, i) => {
    const tag = document.createElement('span')
    tag.dataset.person = String(i + 1)
    tag.textContent = t.person(i + 1)
    return tag
  }))
  cards.replaceChildren(...(shared ? devices : []).map((device, i) => {
    const card = document.createElement('div')
    card.dataset.person = String(i + 1)
    // Touch buttons already say what they do.
    card.hidden = device === 'touch'
    const name = document.createElement('b')
    name.textContent = t.person(i + 1)
    const board = boardOf(device)
    const caps = board ? (['pass', 'shoot', 'shove', 'run'] as const).map(action => capFor(keys[board], action, t)) : padCaps
    card.append(name, ...caps.map((key, k) => {
      const item = document.createElement('span')
      const cap = document.createElement('kbd')
      if (board) cap.textContent = key
      else cap.className = `pad ${key}`
      const text = document.createElement('span')
      // The first three change their job all the time, but running stays what it is.
      if (k > 2) text.textContent = t.sprint
      item.append(cap, text)
      return item
    }))
    return card
  }))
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
const toneOf = (match: Match, side: number) => !match.people.length || match.joined(side as Side) ? 'ours' : 'theirs'

// The dunk that is about to score, until its points are known.
let slam: { call: string; size: string } | null = null

// Shows a short call for the plays worth shouting about.
export function announce(cue: Cue, match: Match, t: Words) {
  const { calls } = t
  const { player } = cue

  switch (cue.type) {
    case 'shoot': {
      if (!player || !match.plays(player) || !match.shot) break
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
    case 'toss': if (player && match.plays(player) && cue.power) flash(t.perfect, 'perfect'); break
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
    case 'shush': flash(match.joined(cue.power as Side) && !match.joined(cue.power ? 0 : 1) ? calls.shush : calls.dark, 'perfect'); break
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

// What each of the three buttons would do for somebody right now, whether a skill is
// ready, and whether calling for the ball would get them anything.
function jobs(match: Match, me: Player, t: Words) {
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
  const calling = !holding && !me.ring && me.action !== 'grab' && handOffer(match, me) === 'call'
  const open = calling && match.holder === match.mate(me)
  return { labels, primed: holding && !top && offer === 'skill', open, quiet: calling && !open }
}

type Project = (x: number, y: number, z: number) => { x: number; y: number }

export function updateHud(match: Match, t: Words, project: Project, devices: readonly Device[]) {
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

  // The buttons on screen belong to whoever touches them, and otherwise to the only person.
  const people = match.people.map(index => match.players[index]!)
  const me = people[Math.max(0, devices.indexOf('touch'))]!
  const mine = jobs(match, me, t)
  for (const [action, items] of Object.entries(hints)) {
    for (const item of items) set(item, mine.labels[action as keyof typeof hints])
  }
  document.body.classList.toggle('primed', mine.primed)
  document.body.classList.toggle('callable', mine.open)
  document.body.classList.toggle('quiet-pass', mine.quiet)
  if (shared) people.forEach((person, i) => shareCard(match, person, i, t, project))

  // A new plan shows over the teammate's head for a moment.
  for (const name of planNames) set(name, t.plans[match.orders[me.side]])
  orders.forEach((label, i) => {
    const side = i as Side
    const plan = match.orders[side]
    const mate = match.players.find(player => player.side === side && !match.plays(player))
    if (plan !== label.shown) {
      if (label.shown !== null) label.until = performance.now() + 1600
      label.shown = plan
    }
    const { order } = label
    order.hidden = performance.now() > label.until || match.stopped || !mate || !match.joined(side)
    if (order.hidden || !mate) return
    const head = project(mate.x, mate.y + mate.traits.height * 1.2, mate.z)
    set(order, t.plans[plan])
    const half = order.offsetWidth / 2 + 8
    order.style.translate = `${Math.round(Math.min(innerWidth - half, Math.max(half, head.x)))}px ${Math.round(head.y)}px`
  })

  // The camera stays with the person, so point at the ball if it leaves the screen.
  const at = project(match.ball.x, match.ball.y, match.ball.z)
  const edge = Math.min(innerWidth - 26, Math.max(26, at.x))
  finder.hidden = Math.abs(edge - at.x) < 14
  if (!finder.hidden) {
    finder.style.translate = `${Math.round(edge)}px ${Math.round(Math.min(innerHeight * 0.7, Math.max(innerHeight * 0.24, at.y)))}px`
    finder.classList.toggle('left', at.x < edge)
  }

  // A jump-shot gauge beside each shooter: the marker climbs through the bright band at the top of the jump.
  gauges.forEach((gauge, i) => {
    const shooter = people[i]
    gauge.hidden = !(shooter?.action === 'shoot' && (match.holder === shooter || shooter.hoop || shooter.prop))
    if (gauge.hidden || !shooter) return
    const { x, y } = project(shooter.x, shooter.y + shooter.traits.height * 0.75, shooter.z)
    gauge.style.translate = `${Math.round(x)}px ${Math.round(y)}px`
    gauge.style.setProperty('--at', String(Math.min(1, shooter.t / (shooter.peak * 1.75))))
    gauge.style.setProperty('--from', String((shooter.peak - shooter.knack) / (shooter.peak * 1.75)))
    gauge.style.setProperty('--band', String(2 * shooter.knack / (shooter.peak * 1.75)))
  })
}

// Keeps the tag over somebody's head, and their card up to date.
function shareCard(match: Match, person: Player, i: number, t: Words, project: Project) {
  const { labels, primed, open, quiet } = jobs(match, person, t)
  const card = cards.children[i]!
  const items = card.querySelectorAll('span > span')
  const list = [labels.pass, labels.shoot, labels.shove]
  list.forEach((text, k) => set(items[k]!, text))
  card.classList.toggle('primed', primed)
  card.classList.toggle('callable', open)
  card.classList.toggle('quiet-pass', quiet)

  const tag = tags.children[i] as HTMLElement
  const head = person.above ?? person
  const { x, y } = project(head.x, head.y + head.traits.height * 1.16, head.z)
  tag.hidden = match.stopped
  tag.style.translate = `${Math.round(x)}px ${Math.round(y)}px`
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
