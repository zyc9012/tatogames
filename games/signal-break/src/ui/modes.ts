import { modeIds, type ModeId } from '../modes.ts'
import { button, element } from './dom.ts'

// The arrow beside the start opens a list of the modes. Returns what shows the one that is set.
export function bindModes(pick: (mode: ModeId) => void) {
  const opener = button('mode'), list = element('modes')
  const options = modeIds.map(id => {
    const option = document.createElement('button')
    option.role = 'menuitemradio'
    option.tabIndex = -1
    option.innerHTML = `<b data-text="${id}"></b><small data-text="${id}Hint"></small>`
    option.addEventListener('click', () => {
      pick(id)
      show(false)
      // One more key starts it, unless the map still loads.
      const start = button('start')
      ;(start.disabled ? opener : start).focus()
    })
    return option
  })
  list.append(...options)

  function show(open: boolean) {
    list.hidden = !open
    opener.setAttribute('aria-expanded', String(open))
    if (open) options.find(option => option.ariaChecked === 'true')?.focus()
  }

  opener.addEventListener('click', () => show(!!list.hidden))
  opener.addEventListener('keydown', event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    show(true)
  })
  list.addEventListener('keydown', event => {
    const at = options.findIndex(option => option === document.activeElement), { length } = options
    const next = { ArrowDown: at + 1, ArrowUp: at - 1 + length, Home: 0, End: length - 1 }[event.key]
    if (next !== undefined) options[next % length]!.focus()
    else if (event.key === 'Tab') return show(false)
    else if (event.key === 'Escape') {
      show(false)
      opener.focus()
    } else return
    event.preventDefault()
  })
  document.addEventListener('pointerdown', event => {
    if (!list.hidden && event.target instanceof Node && !element('play').contains(event.target)) show(false)
  })

  return (mode: ModeId) => options.forEach((option, i) => { option.ariaChecked = String(modeIds[i] === mode) })
}
