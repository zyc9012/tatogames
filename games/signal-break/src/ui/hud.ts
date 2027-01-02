import type { Level } from '../maps/level.ts'
import type { Impact } from '../simulation/damage.ts'
import { creditLimit, eliminationAward } from '../simulation/economy.ts'
import { grenades } from '../simulation/grenades.ts'
import type { Match } from '../simulation/match.ts'
import type { Blow, Round } from '../simulation/round.ts'
import { element, text } from './dom.ts'
import { deathCard, feedRow, profiles } from './feed.ts'
import { funds, gunName, resultNotice, type Text } from './locale.ts'
import { Radar } from './radar.ts'
import { Scoreboard } from './scoreboard.ts'
import { buyTimeLeft } from './shop.ts'

const slots = ['primary', 'secondary'] as const

// The crosshair opens no further than this from its middle, in pixels.
const widest = 90

export class Hud {
  private root = element('hud')
  private radar: Radar | undefined
  private scoreboard = new Scoreboard()
  private crosshair = element('reticle')
  private scope = element('scope')
  private marker = element('marker')
  private hitUntil = 0
  private figures = element('figures')
  private glare = element('glare')
  private incoming = element('incoming')
  private hp = element('hp')
  private streak = element('streak')
  private death = deathCard()
  private feed = Array.from(document.querySelectorAll<HTMLElement>('#feed > span'), feedRow)
  private interaction = element('interaction')
  private actionProgress = document.querySelector<HTMLProgressElement>('#action-progress')!
  private weapon = document.querySelector<HTMLElement>('.weapon')!
  private supply = document.querySelector<HTMLElement>('.supply')!
  private draw = document.querySelector<HTMLProgressElement>('#draw')!
  private throwState = element('throw-state')
  private knife = element('knife')
  private device = element('device')
  private slots = slots.map(slot => {
    const row = element(slot)
    return { slot, row, name: row.querySelector('span')!, icon: row.querySelector('i')! }
  })
  private belt = grenades.map(kind => {
    const row = element(`slot-${kind}`)
    row.insertAdjacentHTML('afterbegin', profiles[kind])
    return { kind, row, count: row.querySelector('small')! }
  })

  constructor() {
    this.knife.querySelector('i')!.innerHTML = profiles.knife
  }

  open(level: Level) {
    this.radar = new Radar(level)
  }

  hit(impact: Impact, time: number) {
    this.hitUntil = time + (impact.health ? .14 : .27)
    this.marker.classList.toggle('down', !impact.health)
  }

  // What a hit did, rising from above whoever took it. It pushes up a line what stands there already.
  figure({ impact, through }: Blow, { x, y }: { x: number, y: number }, t: Text) {
    for (const { offsetLeft, offsetWidth, style } of this.figures.querySelectorAll('span')) {
      if (Math.abs(offsetLeft - x) < offsetWidth) style.setProperty('--line', String(Number(style.getPropertyValue('--line')) + 1))
    }
    const figure = document.createElement('span')
    figure.className = impact.health ? impact.zone : `${impact.zone} out`
    figure.innerHTML = `${through ? '<svg><use href="#through"/></svg>' : ''}<b>${impact.damage}</b>` +
      `${impact.absorbed ? '<svg><use href="#vest"/></svg>' : ''}<small>${impact.health ? t.remains.replace('{n}', String(impact.health)) : t.downed}</small>`
    figure.style.left = `${x}px`
    figure.style.top = `${y}px`
    figure.onanimationend = () => figure.remove()
    this.figures.append(figure)
  }

  reset() {
    this.figures.replaceChildren()
    this.hitUntil = 0
    this.marker.toggleAttribute('hidden', true)
    delete this.root.dataset.winner
    text(element('round-detail'), '')
    text(element('round-next'), '')
  }

  private combat(game: Round, t: Text) {
    const { viewer, wound, time } = game
    for (const update of this.feed) update(game, t)
    if (this.hp.textContent !== String(viewer.health)) {
      text(this.hp, String(viewer.health))
      this.hp.style.setProperty('--health', `${viewer.health}%`)
      this.hp.classList.toggle('alert', viewer.health <= 30)
    }
    element('protection').hidden = !viewer.armor
    text(element('armor'), String(viewer.armor))
    if (this.streak.childElementCount !== game.kills) {
      this.streak.innerHTML = Array.from({ length: game.kills }, (_, i) => {
        const angle = (i - (game.kills - 1) / 2) * 16
        return `<i style="transform:rotate(${angle}deg)"><svg><use href="#skull"/></svg></i>`
      }).join('')
    }

    const hurt = wound && game.human.health && time - wound.time < .7
    this.incoming.toggleAttribute('hidden', !hurt)
    if (hurt) {
      const { x, z } = game.player.position
      const angle = Math.atan2(wound.source.x - x, z - wound.source.z) - game.yaw
      this.incoming.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`
      this.incoming.style.opacity = String(Math.min(1, (.7 - time + wound.time) * 3))
    }
    this.marker.toggleAttribute('hidden', !game.human.health || time >= this.hitUntil)
  }

  private weapons(game: Round, t: Text) {
    const { viewer, device, spectating } = game
    const { inventory } = viewer
    const { active, grenade, knife } = inventory
    this.weapon.hidden = this.supply.hidden = !viewer.health
    if (!viewer.health) return

    for (const { slot, row, name, icon } of this.slots) {
      const gun = inventory.slots[slot]
      row.hidden = !gun || (!!spectating && gun !== active)
      row.setAttribute('aria-current', String(!!gun && gun === active))
      if (!gun) continue
      const label = gunName(gun.spec.name, t)
      if (name.textContent !== label) {
        text(name, label)
        icon.innerHTML = profiles[gun.spec.name]
      }
    }
    this.knife.hidden = !!spectating && !knife
    this.knife.setAttribute('aria-current', String(knife))
    for (const item of this.belt) {
      const count = inventory.counts[item.kind]
      item.row.hidden = !count || (!!spectating && item.kind !== grenade)
      item.row.setAttribute('aria-current', String(item.kind === grenade))
      text(item.count, count > 1 ? `×${count}` : '')
    }
    const carried = device?.active && device.state.kind === 'carried' && device.state.carrier === viewer
    this.device.hidden = !carried && !inventory.device
    this.device.setAttribute('aria-current', String(inventory.device))

    element('ammo').hidden = !active
    const action = (knife || inventory.device) && (inventory.draw ? 'drawing' : inventory.swing?.cut)
    element('knife-state').hidden = !action
    if (action) text(element('knife-state'), t[action])
    text(element('rounds'), String(game.ammo).padStart(2, '0'))
    this.draw.hidden = !inventory.draw
    if (inventory.draw) this.draw.value = 1 - inventory.draw / inventory.drawTime
    this.throwState.hidden = !grenade
    if (grenade) {
      const status = inventory.draw ? 'drawing' : inventory.release ? 'release' : inventory.strength ?? 'ready'
      text(this.throwState.querySelector('b')!, t[grenade])
      text(this.throwState.querySelector('span')!, t[status])
    }
  }

  private mission(match: Match, t: Text) {
    const { device, human, inventory, attackCall, time, misplaced } = match.round
    const objective = element('objective')
    if (!device || match.phase !== 'live') {
      objective.hidden = this.interaction.hidden = true
      return
    }

    const { operator, state } = device
    const attacking = human.team === 'attacker'
    let task = ''
    if (state.kind === 'armed') task = `${attacking ? t.guardSite : t.retake} ${t[state.site]}`
    else if (attacking && state.kind === 'dropped') {
      task = human.health && state.exclude === human && !state.flight.flying ? t.stepAway : t.dropped
    } else if (attackCall?.since && time - attackCall.since < 3) {
      task = `${t.rotate} ${t[attackCall.site]}`
    }
    objective.hidden = !task
    text(element('objective-label'), task)

    const active = operator?.team === human.team
    const prompt = device.action(human)
    const refused = inventory.device && time - misplaced < 1.5
    if (active) {
      const work = state.kind === 'armed' ? t.defusing : t.planting
      text(element('action-label'), operator === human ? work : `${t.ally} · ${work}`)
    } else if (prompt && (prompt === 'plant' || inventory.canStow)) {
      text(element('action-label'), t[prompt])
    } else if (refused) {
      text(element('action-label'), t.sitesOnly)
    } else {
      this.interaction.hidden = true
      return
    }
    this.interaction.hidden = false
    const key = element('use-key')
    key.hidden = active ? operator !== human : !prompt
    text(key, inventory.device ? t.left : 'E')
    text(element('action-time'), active || prompt ? `${(device.duration - device.elapsed).toFixed(1)}s` : '')
    this.actionProgress.hidden = !active
    this.actionProgress.value = device.elapsed / device.duration
  }

  private notices(match: Match, t: Text) {
    const { round, phase } = match
    const { visitor } = round.human
    text(element('funds'), funds(round.human))
    const earnings = element('earnings')
    // Show queued rewards separately until the verdict actually credits the wallet.
    const pending = phase === 'live'
    const recent = pending && !visitor && round.eliminations.some(e => e.killer === round.human && round.time - e.time < 3)
    const reward = recent ? round.eliminations.reduce((sum, event) =>
      sum + (event.killer === round.human ? eliminationAward(event) : 0), 0) : 0
    const bonus = Math.min(creditLimit - round.human.credits, reward)
    const amount = pending ? bonus : round.human.income
    earnings.hidden = !amount
    if (amount) {
      text(earnings.querySelector('b')!, `+$${amount}`)
      text(earnings.querySelector('span')!, pending ? t.killBonus : t.roundIncome)
    }

    const notice = element('round-title')
    const result = resultNotice(match, t)
    element('round-notice').hidden = phase === 'live'
    element('buy-hint').hidden = phase !== 'ready'
    const sign = element('buy-sign')
    sign.hidden = phase !== 'live' || !match.buying
    if (!sign.hidden) text(sign.querySelector('b')!, visitor ? '' : String(buyTimeLeft(match)))
    element('target-sign').hidden = !visitor
    text(element('board-mode'), result?.title ?? t.demolition)
    if (phase === 'ready') {
      const change = match.number === match.switchRound ? `${t.switched}  ·  ` : ''
      const target = round.attackCall ? `${t.target} ${t[round.attackCall.site]}  ·  ` : ''
      text(notice, `${change}${t[round.human.team]}  ·  ${target}${t.readyIn} ${Math.ceil(match.remaining)}`)
    } else if (result) {
      if (this.root.dataset.winner !== result.winner) this.root.dataset.winner = result.winner
      text(notice, result.title)
      text(element('round-detail'), result.detail)
      text(element('round-next'), result.next)
    }
    element('spectating').hidden = !round.spectating
    if (round.spectating) text(element('watching'), `${t.watching} ${round.spectating.slot + 1}`)
  }

  update(match: Match, t: Text, board: boolean, spreadRadius: number) {
    const game = match.round
    this.root.classList.toggle('down', !game.human.health)
    this.root.classList.toggle('defending', game.human.team === 'defender')
    this.root.classList.toggle('fallen', !!game.deathView)
    this.root.classList.toggle('tour', game.human.visitor)
    if (!game.deathView) this.radar?.update(game, t)
    this.death(game, t)
    this.scoreboard.update(match, t, board && !game.human.visitor)
    this.notices(match, t)
    this.mission(match, t)
    this.combat(game, t)
    this.weapons(game, t)

    this.scope.hidden = !game.scoped
    // Of whoever the player watches, too.
    const { viewer } = game
    this.crosshair.hidden = !viewer.health || !!viewer.inventory.active?.hasScope || viewer.busy || game.device?.operator === viewer
    if (!this.crosshair.hidden) this.crosshair.style.setProperty('--gap', `${Math.min(widest, 5 + spreadRadius)}px`)
    this.glare.hidden = !game.glare || !match.inCombat
    if (game.glare) this.glare.style.opacity = String(game.glare)
  }
}
