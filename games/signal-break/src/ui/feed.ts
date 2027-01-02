import ak47 from '../../assets/weapons/ak-47.svg?raw'
import awp from '../../assets/weapons/awp.svg?raw'
import desertEagle from '../../assets/weapons/desert-eagle.svg?raw'
import knife from '../../assets/weapons/knife.svg?raw'
import m4a4 from '../../assets/weapons/m4a4.svg?raw'
import usp from '../../assets/weapons/usp.svg?raw'
import type { GrenadeKind } from '../simulation/grenades.ts'
import { deathViewTime, type Elimination, type Round } from '../simulation/round.ts'
import { element } from './dom.ts'
import { gunName, playerName, type Text } from './locale.ts'

// Bundle the projected outlines so the first elimination needs no fetch or 3D pass.
export const profiles: Record<Elimination['weapon'] | GrenadeKind, string> = {
  USP: usp, 'Desert Eagle': desertEagle, 'AK-47': ak47, M4A4: m4a4, AWP: awp, knife,
  he: `<svg aria-hidden="true" viewBox="0 0 21 24">
    <path fill-rule="evenodd" d="M7 1H15L20 9L18 10L14 4H12V6Q17 8 17 15Q17 22 10 23H8Q1 22 1 15Q1 8 7 6V5H4V3H7Z"/>
  </svg>`,
  flash: `<svg aria-hidden="true" viewBox="0 0 17 24"><path fill-rule="evenodd"
    d="M4 1H13L17 9H15L12 4H11V6H14V10H13V20H14V23H1V20H2V10H1V6H5V4H4ZM5 11a1.2 1.2 0 1 0 .01 0ZM10 11a1.2 1.2 0 1 0 .01 0ZM7.5 13.8a1.2 1.2 0 1 0 .01 0ZM5 16.6a1.2 1.2 0 1 0 .01 0ZM10 16.6a1.2 1.2 0 1 0 .01 0Z"/></svg>`,
  smoke: `<svg aria-hidden="true" viewBox="0 0 17 24"><path
    d="M5 1H13L17 8H15L12 4H10V7H13V10H1V7H5ZM1 11H13V19H1ZM1 20H13V23H1Z"/></svg>`,
  fall: `<svg aria-hidden="true" viewBox="0 0 22 24"><path
    d="M15 1a2.5 2.5 0 1 0 .01 0ZM6 1 12 8 17 7 20 4 21.5 5.5 18 9.5 13 11 13.5 14 9 20 7 18.7 10 13.5 8.5 10 3 12 1 9 7.5 8 4.5 2.5ZM1 21.5H21V23H1Z"/></svg>`,
}

function weaponLabel({ weapon, headshot, through }: Elimination, t: Text) {
  const name = weapon === 'he' || weapon === 'knife' ? t[weapon] : weapon === 'fall' ? t.fell : gunName(weapon, t)
  return name + (through ? ` · ${t.through}` : '') + (headshot ? ` · ${t.headshot}` : '')
}

export function deathCard() {
  const card = element('death-card')
  const killer = element('killer')
  const skip = element('skip-death')
  let shown: Elimination | undefined
  let language: Text | undefined

  return (game: Round, t: Text) => {
    const hit = game.deathView?.elimination
    card.hidden = !hit || game.time - hit.time >= deathViewTime
    if (!hit || card.hidden) return

    skip.hidden = !game.living(game.human.team)
    killer.style.setProperty('--remaining', String(1 - (game.time - hit.time) / deathViewTime))
    if (hit === shown && t === language) return
    shown = hit
    language = t
    const by = hit.killer
    killer.className = by?.team ?? ''
    if (by) killer.dataset.slot = String(by.slot)
    killer.innerHTML = by ? `<i class="portrait" aria-hidden="true"></i>
      <div><small>${t.killedBy}</small><b>${playerName(by, game.human, t)}</b></div>
      <div>${profiles[hit.weapon]}<small>${weaponLabel(hit, t)}</small></div>` : `<div><b>${t.fell}</b></div><div>${profiles.fall}</div>`
  }
}

export function feedRow(row: HTMLElement, index: number) {
  let shown: Elimination | undefined
  let language: Text | undefined

  return (game: Round, t: Text) => {
    const event = game.eliminations.at(-1 - index)
    const current = event && game.time - event.time <= 4 ? event : undefined
    if (current === shown && t === language) return
    shown = current
    language = t
    row.hidden = !current
    if (!current) return

    const { killer, victim, weapon, headshot, through } = current
    const to = playerName(victim, game.human, t)
    const label = weaponLabel(current, t)
    const signs = [through && '#through', headshot && '#skull'].map(sign => sign
      ? `<svg aria-hidden="true" viewBox="0 0 24 24"><use href="${sign}"/></svg>` : '').join('')
    row.classList.toggle('personal', killer === game.human || victim === game.human)
    row.setAttribute('aria-label', killer ? `${playerName(killer, game.human, t)} ${t.downed} ${to} · ${label}` : `${to} · ${label}`)
    row.innerHTML = `${killer ? `<b class="${killer.team}">${playerName(killer, game.human, t)}</b>` : ''}
      ${profiles[weapon]}${signs}<b class="${victim.team}">${to}</b>`
    // Fit the long blade between pistol and rifle widths without changing the row height.
    if (weapon === 'knife') row.querySelector('svg')!.setAttribute('width', '3.5em')
  }
}
