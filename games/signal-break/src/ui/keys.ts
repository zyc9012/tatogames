import { element } from './dom.ts'
import type { Text } from './locale.ts'

type Name = keyof Text

// Every key by what it is for. Names in braces are buttons of the mouse. Keys
// in a row that do different things name all of them in turn.
const groups: readonly (readonly [title: Name, keys: readonly (readonly [keys: string, ...does: Name[]])[]])[] = [
  ['moving', [['WASD', 'move'], ['Shift', 'walk'], ['Space', 'jump'], ['Ctrl / C', 'crouch'], ['{mouse} / ← ↑ ↓ →', 'look']]],
  ['fighting', [
    ['1 / 2 / 3', 'rifle', 'pistol', 'knife'], ['Q', 'lastWeapon'], ['{left} / F', 'fire'], ['{right} / V', 'toggleScope'],
    ['R', 'reload'], ['G', 'drop'],
  ]],
  ['knife', [['{left} / F', 'slash'], ['{right} / V', 'stab']]],
  ['tour', [['E', 'placeTarget']]],
  ['utility', [
    ['4', 'cycle'], ['6 / 7 / 8', 'he', 'flash', 'smoke'], ['{left} / F', 'overhand'], ['{right} / V', 'underhand'],
    ['{both} / F + V', 'mixed'],
  ]],
  ['disruptor', [['5', 'takeOut'], ['{left} / F', 'plant'], ['E', 'operate']]],
  ['session', [
    ['B', 'buy'], ['Enter', 'deploy'], ['Tab', 'showBoard'], ['M', 'toggle'], ['I', 'toggleDiagnostics'], ['Esc / P', 'pause'],
  ]],
]

const named = (tag: string, name: string) => `<${tag} data-text="${name}"></${tag}>`

// Build the list once. Its words come with every other text of the page.
export function listKeys() {
  element('key-list').innerHTML = groups.map(([title, list]) => `<div>${named('h3', title)}<dl>${list.map(([keys, ...does]) =>
    `<dt><kbd>${keys.replace(/\{(\w+)\}/g, (_, name: string) => named('span', name))}</kbd></dt>
    <dd>${does.map(name => named('span', name)).join(' / ')}</dd>`).join('')}</dl></div>`).join('')
}
