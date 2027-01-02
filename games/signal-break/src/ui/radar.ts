import { footprint, topAt, type Outline, type Point, type Solid } from '../maps/geometry.ts'
import type { Level, Storey } from '../maps/level.ts'
import type { Site } from '../simulation/device.ts'
import { teamSize, type Team } from '../simulation/fighter.ts'
import { supply } from '../simulation/grenades.ts'
import type { Round } from '../simulation/round.ts'
import { element, text } from './dom.ts'
import type { Text } from './locale.ts'

const radius = 30
type RadarPoint = ReturnType<typeof radarPoint>

// World X/Z already match the map's right/down axes. Turn the terrain
// opposite the camera and keep readable pins upright, even at the rim.
export function radarPoint(eye: Point, yaw: number, at: Point, inset: number) {
  const dx = at.x - eye.x, dz = at.z - eye.z
  const sin = Math.sin(yaw), cos = Math.cos(yaw)
  const limit = radius - inset
  const distance = Math.hypot(dx, dz)
  const k = distance > limit ? limit / distance : 1
  return { x: (dx * cos + dz * sin) * k, y: (dz * cos - dx * sin) * k, edge: k < 1 }
}

function shape(area: Outline) {
  return `M${area.join('L')}Z`
}

function outline(s: Solid) {
  return shape(footprint(s))
}

// Lowest ground first. The last shade is for rooms upstairs.
const shades = ['#6c9c9c', '#769da3', '#809eaa', '#8aa1b0', '#96a7b5', '#a3aebb', '#b0b6c0', '#d2cab6']

// The part of a convex area where a linear measure is not negative.
function clip(area: Outline, measure: (x: number, z: number) => number): Outline {
  return area.flatMap(([x, z], i) => {
    const [u, w] = area[(i + 1) % area.length]!
    const a = measure(x, z), b = measure(u, w)
    const crossing = a * b < 0 ? [[x + (u - x) * a / (a - b), z + (w - z) * a / (a - b)] as const] : []
    return a >= 0 ? [[x, z] as const, ...crossing] : crossing
  })
}

// Cut a slope wherever its height takes the next shade, so that pieces side by
// side change together. All heights above the ground are upstairs.
function bands(s: Solid, [low, high]: readonly [number, number]) {
  const area = footprint(s), heights = area.map(([x, z]) => topAt(s, x, z))
  const step = (high - low) / (shades.length - 2)
  const shade = (y: number) => Math.max(0, Math.min(shades.length - 1, Math.round((y - low) / step)))
  const first = shade(Math.min(...heights)), last = shade(Math.max(...heights))
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const level = first + i, from = low + (level - .5) * step
    const above = i ? clip(area, (x, z) => topAt(s, x, z) - from) : area
    return { level, area: level < last ? clip(above, (x, z) => from + step - topAt(s, x, z)) : above }
  })
}

// Slanted strokes across a slab, a metre apart.
function hatch({ x0, z0, x1, z1 }: Solid) {
  let lines = ''
  for (let sum = Math.ceil(x0 + z0); sum < x1 + z1; sum++) {
    lines += `M${Math.min(x1, sum - z0)} ${Math.max(z0, sum - x1)}L${Math.max(x0, sum - z1)} ${Math.min(z1, sum - x0)}`
  }
  return lines
}

// The ground as drawn on both the radar and the plan, with its slopes, stairs
// and the courts where devices go.
function terrain({ floors, decks, chart }: Storey) {
  const paths = shades.map(() => '')
  for (const { area, level } of floors.flatMap(s => bands(s, chart.ground))) paths[level] += shape(area)
  const lines = chart.treads.map(edge => `M${edge.join('L')}`).join('')
  const courts = Object.values(chart.courts).map(shape).join('')
  return `${paths.map((d, i) => `<path d="${d}" fill="${shades[i]}"/>`).join('')}
    <path d="${chart.culverts?.map(hatch).join('') ?? ''}" fill="none" stroke="#4e7377" stroke-width=".42"/>
    <path d="${lines}" fill="none" stroke="#39485a" stroke-width=".14"/>
    <path d="${courts}" fill="none" stroke="#f2a03d" stroke-width=".6"/>
    <path d="${chart.cover.map(outline).join('')}" fill="#434653"/>
    <path d="${decks.map(outline).join('')}" stroke="#ced6e1" stroke-width=".45" fill="#687184"/>`
}

const badges = { attacker: 'm4 12 8-8 8 8M4 20l8-8 8 8', defender: 'm12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5z' }

const picture = (box: readonly number[], drawing: string) => `<svg viewBox="${box.join(' ')}" aria-hidden="true">${drawing}</svg>`

// Only the ground, as a pattern for the menu: a square of it round the sites.
export function groundPattern(level: Level) {
  const { extent: { east, south }, sites: { a, b } } = level
  const x = east > south ? Math.round((a.x + b.x - south) / 2) : 0
  return picture([x, 0, Math.min(east, south), south], terrain(level))
}

// The whole map for the menu, in the same metres and orientation as the radar.
// A storey below the ground is drawn under the rest, right below its own place.
export function floorPlan(level: Level) {
  const r = 4
  const { extent: { east, south }, basement } = level
  const site = (id: Site, x = level.sites[id].x, z = level.sites[id].z) =>
    `<circle cx="${x}" cy="${z}" r="${r}"/><text x="${x}" y="${z + .57 * r}" font-size="${1.57 * r}">${id.toUpperCase()}</text>`
  const ground = terrain(level)
  const spawns = Object.entries(level.spawns).map(([team, { x, z }]) =>
    `<g class="${team}" transform="translate(${x} ${z})"><circle r="${r}"/>` +
    `<path d="${badges[team as Team]}" transform="scale(.23) translate(-12 -12)"/></g>`).join('')
  const ids: readonly Site[] = ['a', 'b']
  const shown = ids.filter(id => !basement?.sites.includes(id)).map(id => site(id)).join('')
  if (!basement) return picture([0, 0, east, south], ground + shown + spawns)
  const scale = (east - south - 4) / south, middle = level.sites[basement.sites[0]!].x
  const across = (x: number) => middle + (x - middle) * scale, down = (z: number) => south + 4 + z * scale
  return picture([0, 0, east, east], `${ground}${shown}${spawns}
    <g transform="translate(${across(0)} ${down(0)}) scale(${scale})">${terrain(basement)}</g>
    ${basement.sites.map(id => site(id, across(level.sites[id].x), down(level.sites[id].z))).join('')}`)
}

function chart(level: Level) {
  const svg = element('chart')
  // Each bot can drop a gun and a canister in hand, the player two guns and a belt.
  const count = teamSize * 2 * 2 + Object.values(supply).reduce((a, b) => a + b, 0)
  svg.setAttribute('viewBox', `${-radius} ${-radius} ${2 * radius} ${2 * radius}`)
  const { basement } = level
  // Below the ground the storey above stays in sight as a faint outline.
  const storeys = basement ? `<g>${terrain(level)}</g><g hidden><g class="ghost">${terrain(level)}</g>
    ${terrain(basement)}</g>` : terrain(level)
  const way = basement ? '<path class="rise" d="M0-3.7 1.4-1.9H-1.4Z"/><path class="fall" d="M0 3.7 1.4 1.9H-1.4Z"/>' : ''
  svg.innerHTML = `
    <g class="terrain">
      ${storeys}
      <g class="drops">${'<path hidden/>'.repeat(count)}</g>
    </g>
    <g class="sites">${Object.keys(level.sites).map(id =>
      `<g><circle r="2.55"/><text y="1.36">${id.toUpperCase()}</text></g>`).join('')}</g>
    <g class="unit">${`<g hidden><circle r="1.27"/><path d="M0-1.8 1.8 0 0 1.8-1.8 0Z"/>${way}</g>`.repeat(teamSize * 2 - 1)}</g>
    <g id="device-pin" hidden><circle r="2.35"/><path d="M-1.8 0H-1L-.5-1 0 1 1 0H1.8"/>${way}</g>
    <g id="player"><path d="M0 0-9-12A15 15 0 0 1 9-12Z" fill="#fff9c73d"/>
      <path d="M0-2.9 2.1 2.2 0 1.3-2.1 2.2Z" fill="white" stroke="#171c25" stroke-width=".5"/></g>`
  return svg
}

export class Radar {
  private level: Level
  private terrain: Element
  private storeys: readonly Element[]
  private units: NodeListOf<Element>
  private sites: NodeListOf<Element>
  private drops: NodeListOf<Element>
  private device: HTMLElement

  constructor(level: Level) {
    this.level = level
    const svg = chart(level)
    this.terrain = svg.querySelector('.terrain')!
    this.storeys = level.basement ? [...this.terrain.children].slice(0, 2) : []
    this.units = svg.querySelectorAll('.unit g')
    this.sites = svg.querySelectorAll('.sites g')
    this.drops = svg.querySelectorAll('.drops path')
    this.device = element('device-pin')
  }

  private isBelow({ y }: Point) { return y < (this.level.basement?.ceiling ?? -Infinity) }

  update(game: Round, t: Text) {
    const { viewer, yaw, device, human } = game
    const eye = viewer.position
    const below = this.isBelow(eye)
    this.storeys.forEach((node, i) => node.toggleAttribute('hidden', !i === below))
    text(element('zone'), t[this.level.zone(eye)])
    this.terrain.setAttribute('transform', `rotate(${-yaw * 180 / Math.PI}) translate(${-eye.x} ${-eye.z})`)
    const pin = (node: Element, point: Point, inset: number, lift = 0) => {
      const { x, y, edge } = radarPoint(eye, yaw, point, inset)
      node.setAttribute('transform', `translate(${x} ${y + lift})`)
      node.classList.toggle('edge', edge)
      node.classList.toggle('above', below && !this.isBelow(point))
      node.classList.toggle('below', !below && this.isBelow(point))
    }
    // Sites one above the other would hide each other. Move their letters
    // apart, up and down, until they just touch.
    const [a, b] = (['a', 'b'] as const).map(id => radarPoint(eye, yaw, this.level.sites[id], 4)) as [RadarPoint, RadarPoint]
    const gap = b.y - a.y, room = Math.sqrt(Math.max(0, 5.4 ** 2 - (a.x - b.x) ** 2)) - Math.abs(gap)
    const lift = this.level.basement && room > 0 ? (gap < 0 ? -room : room) / 2 : 0
    this.sites.forEach((node, i) => pin(node, this.level.sites[i ? 'b' : 'a'], 4, i ? lift : -lift))

    this.units.forEach((node, i) => {
      const bot = game.bots[i]
      node.toggleAttribute('hidden', !bot)
      if (!bot) return
      const ally = bot.team === human.team
      const visible = bot.health && bot !== viewer && (ally || bot.onRadar)
      node.toggleAttribute('hidden', !visible)
      if (!visible) return
      node.classList.toggle('ally', ally)
      node.setAttribute('data-slot', String(bot.slot))
      pin(node, bot.position, 1.9)
    })
    this.drops.forEach((node, i) => {
      const drop = game.drops[i], at = drop?.flight.position
      const shown = at && this.isBelow(at) === below
      node.toggleAttribute('hidden', !shown)
      if (!shown) return
      node.setAttribute('d', drop.grenade ? 'M0-1.3 1.2 1-1.2 1Z' : 'M-1-1H1V1H-1Z')
      node.setAttribute('transform', `translate(${at.x} ${at.z})`)
    })

    const state = device?.state
    const show = device?.active && (state?.kind === 'armed' || (human.team === 'attacker' &&
      (state?.kind === 'dropped' || (state?.kind === 'carried' && state.carrier !== viewer))))
    this.device.toggleAttribute('hidden', !show)
    if (show) pin(this.device, device.position, 2.8)
  }
}
