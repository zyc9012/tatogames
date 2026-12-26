import { award, captain, fixture, friends, offers, pockets, week, type Cup } from '../cup.ts'
import type { GearId } from '../simulation/gear.ts'
import { roster, type PlayerId } from '../simulation/roster.ts'
import { badge } from './hud.ts'
import { gearIcons, icon } from './icons.ts'
import type { Words } from './locale.ts'

const element = (id: string) => document.getElementById(id)!

function make(tag: string, text = '', name = '') {
  const made = document.createElement(tag)
  made.textContent = text
  if (name) made.className = name
  return made
}

// What somebody wears, with a gap for everything that is still to come.
function pack(gear: readonly GearId[], name: string, t: Words) {
  const list = make('ul', '', 'gear')
  list.setAttribute('aria-label', t.gearOf(name))
  for (let i = 0; i < pockets; i++) {
    const id = gear[i]
    const item = make('li')
    if (id) {
      item.append(icon(gearIcons[id]), t.gear[id][0])
      item.title = t.gear[id][1]
    } else {
      item.className = 'free'
      item.textContent = t.empty
    }
    list.append(item)
  }
  return list
}

const options = (cup: Cup, t: Words) => friends(cup).map(id => new Option(t.players[id], id, false, id === cup.mate))

// Everyone who could come on for the second half.
export function showBench(cup: Cup | null, t: Words) {
  element('swap').hidden = !cup || friends(cup).length < 2
  if (cup) element('sub').replaceChildren(...options(cup, t))
}

// The strip of days, today's match and who is playing it.
export function showWeek(cup: Cup, t: Words) {
  element('days').replaceChildren(...Array.from({ length: week }, (_, day) => {
    const { rival } = fixture(cup, day)
    const state = day < cup.day ? 'won' : day === cup.day ? 'today' : 'later'
    const item = make('li', '', state)
    item.setAttribute('aria-label', `${t.days[day]}: ${t.teams[rival]}, ${t.dayState[state]}`)
    if (state === 'today') item.setAttribute('aria-current', 'date')
    item.append(make('b', t.shortDays[day]), badge(rival))
    return item
  }))

  const { rival, court, twist } = fixture(cup)
  const [name, note] = t.twists[twist]
  element('fixture').textContent = (cup.day === week - 1 ? t.finalAt : t.against7)(t.teams[rival], t.courts[court])
  element('twist').replaceChildren(make('b', name), ` ${note}`)
  element('court-note').textContent = t.tricks[court]

  const me = captain(cup)
  element('me').replaceChildren(make('small', t.you), make('b', t.players[me]), make('em', t.skills[roster[me].skill]), pack(cup.gear[0], t.players[me], t))
  element('mate').replaceChildren(...options(cup, t))
  element('mate-pack').replaceChildren(make('em', t.skills[roster[cup.mate].skill]), pack(cup.gear[1], t.players[cup.mate], t))
}

// Three things to choose from, each for either of the two.
export function showPrizes(cup: Cup, t: Words, take: (next: Cup) => void) {
  const label = [t.forYou, t.forMate(t.players[cup.mate])] as const
  element('offers').replaceChildren(...offers(cup).map(id => {
    const [name, note] = t.gear[id]
    const card = make('li')
    card.append(icon(gearIcons[id]), make('b', name), make('p', note))

    const row = make('div')
    for (const to of [0, 1] as const) {
      const button = document.createElement('button')
      button.disabled = cup.gear[to].length >= pockets
      button.textContent = button.disabled ? t.noRoom(label[to]) : label[to]
      button.setAttribute('aria-label', `${name}: ${button.textContent}`)
      button.addEventListener('click', () => take(award(cup, id, to)))
      row.append(button)
    }
    card.append(row)
    return card
  }))
}

export const isFriend = (cup: Cup, id: string): id is PlayerId => (friends(cup) as string[]).includes(id)
