import { teamSize, type Team } from '../simulation/fighter.ts'
import type { Match } from '../simulation/match.ts'
import type { Round } from '../simulation/round.ts'
import { element, text } from './dom.ts'
import { playerName, switchHint, type Text } from './locale.ts'

const portrait = `<i class="portrait" aria-hidden="true"><svg><use href="#skull"/></svg></i>`
const switchMark = `<svg aria-hidden="true" viewBox="0 0 20 24">
  <path d="M5 21V3m-4 4 4-4 4 4M15 3v18m-4-4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="2"/>
</svg>`

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function squad(team: Team, key: 'attack' | 'defense') {
  const lineup = element(`${team}-lineup`)
  const board = element(`${team}-board`)
  const cards = Array.from({ length: teamSize }, (_, slot) => {
    const card = document.createElement('div')
    card.dataset.slot = String(slot)
    card.setAttribute('role', 'img')
    card.innerHTML = `${portrait}<svg class="carrier" aria-hidden="true"><use href="#device-glyph"/></svg>`
    lineup.append(card)
    return card
  })

  const rows = cards.map((_, index) => {
    const tr = document.createElement('tr')
    if (!index) {
      tr.innerHTML = `<th scope="rowgroup" rowspan="${teamSize}" class="team-total">
        <svg aria-hidden="true"><use href="#${team}-badge"/></svg><strong></strong>
        <span data-text="${team}"></span><small><span data-text="alive"></span> <b></b></small>
        <small class="difficulty"></small></th>`
    }
    tr.insertAdjacentHTML('beforeend', `<th scope="row"><div class="identity">${portrait}<span></span></div></th>
      <td></td><td></td><td></td><td></td><td></td><td></td>`)
    board.append(tr)
    return { tr, name: tr.querySelector('.identity span')!, values: tr.querySelectorAll('td') }
  })

  return (match: Match, t: Text, open: boolean) => {
    const { round } = match
    const { human, device } = round
    const squad = match.squad(team)
    const friends = squad === 'allies'
    const wins = String(match.score[squad])
    const alive = round.living(team)
    text(element(`${key}-wins`), wins)
    text(element(`${key}-alive`), String(alive))
    lineup.classList.toggle('friendly', friends)
    for (const fighter of round.squads[team]) {
      const card = cards[fighter.slot]!
      const status = fighter.health ? t.alive : t.fallen
      const carrying = friends && !!device?.active && device.state.kind === 'carried' && device.state.carrier === fighter
      const label = `${playerName(fighter, human, t)} · ${status}${carrying ? ` · ${t.carrier}` : ''}`
      if (card.ariaLabel !== label) card.ariaLabel = label
      card.classList.toggle('out', !fighter.health)
      card.classList.toggle('viewed', fighter === round.viewer && !!fighter.health)
      card.classList.toggle('carrying', carrying)
      // Enemy cards reveal deaths, never remaining health or the carrier.
      if (friends) card.style.setProperty('--health', `${fighter.health}%`)
      else card.style.removeProperty('--health')
    }
    if (!open) return

    text(board.querySelector('.team-total strong')!, wins)
    text(board.querySelector('.team-total b')!, `${alive}/${teamSize}`)
    text(board.querySelector('.difficulty')!, `AI · ${t[match.difficulty[squad]]}`)
    // Sort a copy: squad order controls bot assignments and spectator switching.
    const ranked = [...round.squads[team]].sort((a, b) =>
      b.stats.damage - a.stats.damage || b.stats.kills - a.stats.kills || a.slot - b.slot)
    ranked.forEach((fighter, i) => {
      const { tr, name, values } = rows[i]!
      const { kills, deaths, assists, headshots, damage } = fighter.stats
      tr.classList.toggle('local', fighter === human)
      tr.classList.toggle('out', !fighter.health)
      tr.classList.toggle('watching', fighter === round.spectating)
      if (tr.dataset.slot !== String(fighter.slot)) tr.dataset.slot = String(fighter.slot)
      text(name, playerName(fighter, human, t))
      const funds = friends ? `$${fighter.credits}` : '—'
      const rate = kills ? `${Math.round(100 * headshots / kills)}%` : '—'
      const stats = [funds, kills, deaths, assists, rate, damage]
      values.forEach((cell, j) => text(cell, String(stats[j])))
    })
  }
}

export class Scoreboard {
  private overlay = element('scoreboard')
  private teams = [squad('defender', 'defense'), squad('attacker', 'attack')]
  private history = element('round-history')
  private previous: Round | undefined
  private results = 0
  private language: Text | undefined

  update(match: Match, t: Text, open: boolean) {
    this.overlay.hidden = !open
    const device = match.round.device
    element('match').classList.toggle('armed', !!device?.active && device.state.kind === 'armed')
    text(element('time-left'), match.result ? '–:––' : clock(Math.ceil(match.remaining)))
    text(element('round-label'), `${t.round} ${match.number}`)
    for (const update of this.teams) update(match, t, open)
    if (!open) return

    text(element('play-time'), clock(Math.floor(match.elapsed)))
    text(element('board-target'), t.firstTo.replace('{n}', String(match.winsRequired)))
    // Halftime moves the winning squad's row without adding another result.
    if (this.previous === match.round && this.results === match.history.length && this.language === t) return
    this.previous = match.round
    this.results = match.history.length
    this.language = t
    const defenders = match.squad('defender')
    this.history.ariaLabel = `${t.history} · ${switchHint(match.winsRequired, t)}`
    this.history.innerHTML = Array.from({ length: 2 * match.winsRequired - 1 }, (_, i) => {
      const divider = i + 1 === match.switchRound ? switchMark : ''
      const result = match.history[i]
      if (!result) {
        const next = i === this.results && !match.winner
        return `${divider}<i aria-hidden="true" class="${next ? 'next' : ''}"></i>`
      }
      const { winner, side, reason } = result
      const title = `${t.round} ${i + 1} · ${t[winner]} · ${t[side]} · ${t[reason]}`
      return `${divider}<i role="listitem" aria-label="${title}" class="${side} ${winner === defenders ? 'above' : 'below'}">
        <svg aria-hidden="true"><use href="#${reason === 'elimination' ? 'skull' : reason}"/></svg></i>`
    }).join('')
  }
}
