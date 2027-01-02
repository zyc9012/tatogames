import { availability, choice, isGun, price, type Item } from '../simulation/economy.ts'
import { firearms } from '../simulation/firearm.ts'
import { grenades, supply } from '../simulation/grenades.ts'
import { buyTime, type Match } from '../simulation/match.ts'
import { button, element, text } from './dom.ts'
import { funds, gunName, type Text } from './locale.ts'

const armor = `<svg viewBox="0 0 80 60" aria-hidden="true">
  <path d="M19 8 31 3q9 16 18 0l12 5-3 14 6 6v24l-24 5-24-5V28l6-6Z" fill="#4c6168" stroke="#9fb0ae"/>
  <path d="M25 20h30v22H25z" fill="#293f49"/><path d="M29 26h22m-22 5h22m-22 5h22" stroke="#859894" stroke-width="3"/>
  <path d="M19 44h42v6H19z" fill="#24323a"/>
</svg>`
const helmet = `<svg viewBox="0 0 80 60" aria-hidden="true">
  <path d="M14 35C11 7 33 4 44 6q23 4 23 26l5 3-21 3-6 12H25l-3-10Z" fill="#526872" stroke="#b2c1c1"/>
  <path d="M14 30q38-5 53-2l3 7-21 2-6 10H29l-5-10-10-1Z" fill="#253942"/>
  <path d="M24 17h14v9H24zM29 32h10v9H29z" fill="#839799"/>
  <path d="m20 38 13 16h17l5-13" fill="none" stroke="#b2c1c1" stroke-width="2"/>
</svg>`

export function buyTimeLeft(match: Match) {
  return Math.ceil(buyTime - match.round.time)
}

// Before the start the match waits for the shop. Later it goes on behind it, so
// that one can walk while buying.
export function openShop(dialog: HTMLDialogElement, match: Match, t: Text,
  pictures: ReadonlyMap<Item, HTMLCanvasElement>, leave: (deploy: boolean) => void) {
  const { human } = match.round
  const live = match.phase === 'live'
  const catalog = element('catalog')
  const receipt = element('receipt')
  const cards: { item: Item, card: HTMLButtonElement }[] = []
  catalog.replaceChildren()
  dialog.dataset.team = human.team
  dialog.classList.toggle('live', live)
  button('deploy').hidden = live
  element('buyer').textContent = `${t[human.team]}  /  ${human.visitor ? t.tour : `${t.round} ${match.number}`}`
  receipt.textContent = t.select

  function refresh() {
    element('cash').textContent = funds(human)
    for (const { card, item } of cards) {
      const status = availability(human, item)
      card.setAttribute('aria-disabled', String(status !== 'available'))
      card.dataset.status = status
      card.querySelector('strong')!.textContent = `$${price(human, item)}`
      let info: string
      if (isGun(item)) {
        const spec = firearms[item]
        const mode = spec.automatic ? t.automatic : item === 'AWP' ? t.scoped : t.single
        info = `${mode} · ${spec.capacity} ${t.rounds}`
      } else if (item === 'vest' || item === 'helmet') {
        info = item === 'vest' ? t.vestInfo : t.helmetInfo
      } else info = `${t.inBag} ${human.inventory.counts[item]} / ${supply[item]}`
      card.querySelector('small')!.textContent = status === 'available' ? info : t[status]
    }
  }

  function row(items: readonly Item[]) {
    const group = document.createElement('div')
    for (const item of items) {
      const card = document.createElement('button')
      const name = isGun(item) ? gunName(item, t) : t[item]
      const key = String(cards.length + 1)
      card.setAttribute('aria-keyshortcuts', key)
      card.innerHTML = `<kbd>${key}</kbd><b>${name}</b><strong></strong><small></small>`
      if (item === 'vest' || item === 'helmet') card.insertAdjacentHTML('beforeend', item === 'vest' ? armor : helmet)
      else card.append(pictures.get(item)!)
      card.onclick = () => {
        const result = match.buy(item)
        receipt.textContent = `${name} · ${t[result]}`
        refresh()
      }
      cards.push({ card, item })
      group.append(card)
    }
    catalog.append(group)
  }

  row(choice(human))
  row(['Desert Eagle', 'vest', 'helmet'])
  row(grenades)
  refresh()
  button('shop-back').onclick = () => leave(false)
  button('deploy').onclick = () => leave(true)
  dialog.oncancel = event => {
    event.preventDefault()
    leave(false)
  }
  dialog.onkeydown = event => {
    const back = event.code === 'KeyB'
    const choice = /^[1-9]$/.test(event.key) && cards[Number(event.key) - 1]
    // The keys for walking still reach the player in a round that goes on.
    if (!live || back || choice) event.stopPropagation()
    if (event.repeat || event.altKey || event.metaKey || (event.ctrlKey && !live)) return
    if (back) leave(false)
    else if (choice) choice.card.click()
  }
  dialog.showModal()
  if (live) button('shop-back').focus()
  return () => text(element('shop-guide'), human.visitor ? t.shopTour :
    live ? t.shopLive.replace('{n}', String(buyTimeLeft(match))) : t.shopGuide)
}
