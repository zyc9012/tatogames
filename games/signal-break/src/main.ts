import { preferredLanguage, rememberGame, setLanguage } from '@tatogames/platform'
import { WebGLRenderer } from 'three'

import { id, title } from '../game.json'
import { difficulties, isDifficulty } from './ai/difficulty.ts'
import { Controls } from './input.ts'
import { levels, mapIds } from './maps/index.ts'
import { modes, type ModeId } from './modes.ts'
import { load, profile, save, storageWarning } from './profile.ts'
import { loadArt } from './render/assets.ts'
import { gameDisplay } from './render/quality.ts'
import { readsAssets } from './render/support.ts'
import { framePacer } from './render/timing.ts'
import { View } from './render/view.ts'
import { opposite, type Team } from './simulation/fighter.ts'
import { isWinTarget, maxWins, squads, type Match } from './simulation/match.ts'
import { tick } from './simulation/player.ts'
import { gravest } from './simulation/round.ts'
import { Tour } from './simulation/tour.ts'
import {
  boltSound, bruising, casingSound, changeWeapon, deviceSound, footstep, gearSound, grenadeSound, gunshot, knifeSound, landing,
  magazine, nearbyFire, sound, squadSteps,
} from './sound.ts'
import { Diagnostics } from './ui/diagnostics.ts'
import { button, element } from './ui/dom.ts'
import { Hud } from './ui/hud.ts'
import { listKeys } from './ui/keys.ts'
import { resultNotice, switchHint, words } from './ui/locale.ts'
import { bindModes } from './ui/modes.ts'
import { floorPlan, groundPattern } from './ui/radar.ts'
import { bindSettings } from './ui/settings.ts'
import { openShop } from './ui/shop.ts'

const surface = document.querySelector('canvas')!
const shop = document.querySelector<HTMLDialogElement>('#shop')!
const confirm = document.querySelector<HTMLDialogElement>('#confirm')!
const wins = document.querySelector<HTMLSelectElement>('#wins-required')!
const difficultyFields = squads.map(squad => ({ squad, select: document.querySelector<HTMLSelectElement>(`#${squad}-difficulty`)! }))
const start = button('start')
const resume = button('resume')
const rematch = button('rematch')
const hud = new Hud()
const desktop = !matchMedia('(pointer: coarse) and (hover: none)').matches || matchMedia('(any-pointer: fine)').matches
const { canvas, gl } = desktop ? gameDisplay(surface) : { canvas: surface, gl: null }
document.body.classList.toggle('unsupported', !desktop)
const controls = new Controls(canvas, pause, toggleSound, toggleDiagnostics, prepare, failed => {
  lockFailed = failed
  notice()
})

load()
listKeys()
const localizeSettings = bindSettings(redraw => {
  save()
  if (redraw) resize()
  notice()
}, next => {
  language = next
  platformError = !setLanguage(language)
  localize()
})
let language = preferredLanguage()
let t = words[language]
let platformError = !rememberGame(id)
let lockFailed = false
let audioFailed = false
let screenError = false
let failed = false
let outdated = false
let state: 'menu' | 'playing' | 'shopping' | 'paused' = 'menu'
let side: Team = 'attacker'
// The map on screen, while another one that was picked still loads.
let map = profile.map
let level = levels[map]
let navigation: ReturnType<typeof level.navigation>
let loading = false
let match: Match
let view: View | undefined
let previous = 0
let remainder = 0
let frame = 0
let drawDue: ReturnType<typeof framePacer>
let refreshShop: (() => void) | undefined
let preparation: { yaw: number, pitch: number, seconds: number, board: boolean, moving: boolean } | undefined
let fpsStart: number | undefined
let frameCount = 0
let showDiagnostics = false
let diagnostics: Diagnostics | undefined

// Behind the menu there is always the scene of a match.
function newMatch(mode: ModeId = 'demolition') {
  const { winsRequired, difficulty } = profile
  return modes[mode].begin({ level, navigation, side, winsRequired, difficulty })
}

function named(text: string, id = map) {
  return text.replace('{map}', t[id])
}

function firstTo(count: number) {
  return t.firstTo.replace('{n}', String(count))
}

function notice() {
  const message = !desktop ? '' : !gl ? t.graphics : failed ? named(outdated ? t.outdated : t.failed) :
    gl.isContextLost() && !loading ? t.lost : lockFailed && state === 'playing' ? t.unlock : screenError ? t.screenError :
    audioFailed ? t.audio : storageWarning ? t[storageWarning] : platformError ? t.storage : ''
  element('notice').textContent = message
  element('notice').hidden = !message
}

function describe(node: HTMLElement, label: string) {
  node.setAttribute('aria-label', label)
  node.title = label
}

function tools() {
  const full = !!document.fullscreenElement
  const volume = profile.sound ? t.mute : t.unmute
  button('sound').setAttribute('aria-pressed', String(profile.sound))
  describe(button('sound'), volume)
  button('fullscreen').setAttribute('aria-pressed', String(full))
  describe(button('fullscreen'), full ? t.exit : t.fullscreen)
  notice()
}

// The result or the score of a match that has stopped, in front of its scene.
function pausePage() {
  const { score } = match, side = match.round.human.team, result = resultNotice(match, t)
  const over = match.phase === 'over', touring = match instanceof Tour, title = element('pause-title')
  title.textContent = over && result ? result.title : touring ? t.tourPaused : t.paused
  if (over && result) title.dataset.winner = result.winner
  else delete title.dataset.winner
  for (const [squad, team] of [['ally', side], ['enemy', opposite(side)]] as const) {
    element(`${squad}-side`).textContent = t[team]
    element(`${squad}-wins`).textContent = String(score[squad === 'ally' ? 'allies' : 'enemies'])
    element(`${squad}-wins`).className = team
  }
  element('tally').hidden = touring
  element('summary').textContent = touring ? t[map] :
    [t[map], firstTo(match.winsRequired), `${t.kills} ${match.kills}`, `${t.accuracy} ${match.accuracy}`].join(' · ')
  resume.hidden = over
  resume.textContent = touring ? t.goOn : t.resume
  rematch.textContent = over ? t.again : touring ? t.toSpawn : t.restart
}

function menu() {
  const paused = state === 'paused', waiting = !view || gl?.isContextLost() === true, { mode } = profile
  document.querySelector('main')!.hidden = paused
  element('pause').hidden = !paused
  document.body.classList.toggle('loading', waiting)
  if (paused) pausePage()
  for (const action of [start, resume, rematch, button('leave')]) action.disabled = waiting

  element('mode-name').textContent = t[mode]
  element('menu-title').textContent = t[profile.map]
  element('brief').textContent = t[`${mode}Brief`]
  describe(button('mode'), t.chooseMode)
  showMode(mode)
  for (const rule of document.querySelectorAll<HTMLElement>('.rule')) rule.hidden = !modes[mode].rules
  element('side-hint').textContent = switchHint(profile.winsRequired, t)
  const playable = !failed && !!gl
  element('play').hidden = !playable
  button('retry').hidden = !desktop || playable
  start.querySelector('span')!.textContent = waiting ? named(t.loading, profile.map) : t[`${mode}Start`]
  const plan = element('plan')
  if (plan.dataset.map !== profile.map) plan.innerHTML = floorPlan(levels[profile.map])
  plan.dataset.map = profile.map
  plan.classList.toggle('deep', !!levels[profile.map].basement)
  plan.setAttribute('aria-label', named(t.plan, profile.map))
  canvas.setAttribute('aria-label', `${t[map]} · ${t[mode]}`)
  element('board-map').textContent = t[map]
  tools()
}

function localize() {
  t = words[language]
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  document.title = title[language]
  document.querySelector('.brand b')!.textContent = title[language]
  for (const [key, value] of Object.entries(t)) {
    for (const node of document.querySelectorAll(`[data-text="${key}"]`)) node.textContent = value
    for (const node of document.querySelectorAll<HTMLElement>(`[data-label="${key}"]`)) {
      node.setAttribute('aria-label', value)
    }
  }
  wins.replaceChildren(...Array.from({ length: maxWins }, (_, i) => {
    const count = i + 1
    const length = t.bestOf.replace('{n}', String(2 * count - 1))
    return new Option(`${firstTo(count)} · ${length}`, String(count))
  }))
  wins.value = String(profile.winsRequired)
  for (const { squad, select } of difficultyFields) {
    select.replaceChildren(...difficulties.map(level => new Option(t[level], level)))
    select.value = profile.difficulty[squad]
  }
  localizeSettings(t, language)
  menu()
}

function updateAudio() {
  audioFailed = false
  sound(profile.sound && state === 'playing', () => {
    audioFailed = true
    notice()
  })
}

function toggleSound() {
  profile.sound = !profile.sound
  updateAudio()
  save()
  tools()
}

function resetDiagnostics() {
  diagnostics?.dispose()
  diagnostics = showDiagnostics && state === 'playing' && gl && !gl.isContextLost()
    ? new Diagnostics(gl, profile.quality, t) : undefined
}

function toggleDiagnostics() {
  showDiagnostics = !showDiagnostics
  resetDiagnostics()
}

function resetFrames() {
  preparation = undefined
  fpsStart = undefined
  frameCount = 0
  element('fps').textContent = '—'
  resetDiagnostics()
}

function simulate(renderer: View) {
  const game = match.round
  const command = controls.command()
  const { player, inventory } = game
  const { active, held, reload } = inventory
  renderer.capture(game)
  const shot = match.step(command)
  if (match.round !== game) {
    controls.bind(match.round)
    hud.reset()
    renderer.reset(match.round)
    resetFrames()
    return
  }

  const listener = { position: game.viewer.position, yaw: game.yaw, eye: game.viewer.body.eye }
  for (const strike of renderer.stepEffects(game, shot)) casingSound(listener, strike)
  if (shot) {
    const wound = gravest(shot)
    if (wound) hud.hit(wound.impact, game.time)
    gunshot(player, shot)
  }
  for (const strike of game.strikes) {
    knifeSound(listener, strike)
    if (strike.attacker === game.human && strike.impact) hud.hit(strike.impact, game.time)
  }
  for (const event of game.grenadeEvents) {
    grenadeSound(listener, event)
    if (event.impact) hud.hit(event.impact, game.time)
  }
  for (const { origin, shot } of game.gunfire) nearbyFire(listener, origin, shot, shot.wounds.some(({ victim }) => victim === game.viewer))
  for (const event of game.gearEvents) gearSound(listener, event)
  if (match instanceof Tour) {
    for (const blow of game.blows) {
      const { x, y, z } = blow.victim.position, place = renderer.locate({ x, y: y + 1.9, z })
      if (place) hud.figure(blow, place, t)
    }
  }
  if (game.device) deviceSound(listener, game.device)
  squadSteps(game, level.solids)
  if (game.bruise) bruising(game.bruise)
  if (!game.human.health) return
  if (game.landed) landing()
  else if (game.stepped) footstep(player.stride, player.pace)
  if (inventory.boltEvent) boltSound(inventory.boltEvent)
  if (held !== inventory.held || active !== inventory.active) {
    if (command.action !== 'drop') changeWeapon(inventory.knife ? 'knife' : inventory.held)
  } else if (active && inventory.reload) magazine(active, inventory.reload, reload)
}

function draw(renderer: View, now: number) {
  const { round } = match
  const board = controls.scoreboard
  if (match.phase === 'ready') {
    // The round clock and poses are frozen. Looking around and handling gear
    // change the scene, but the countdown and scoreboard only need a HUD update.
    const { yaw, pitch, moving } = round
    const seconds = Math.ceil(match.remaining)
    if (!preparation || moving || preparation.moving || preparation.yaw !== yaw || preparation.pitch !== pitch) {
      renderer.draw(round, remainder / tick)
    } else if (preparation.seconds === seconds && preparation.board === board) return
    preparation = { yaw, pitch, seconds, board, moving }
  } else {
    const endQuery = diagnostics?.beginDraw()
    try {
      renderer.draw(round, remainder / tick)
    } finally {
      endQuery?.()
    }
  }
  hud.update(match, t, board, renderer.spreadRadius(round.spread))
  if (!match.inCombat) return
  diagnostics?.endFrame()

  if (fpsStart === undefined) {
    fpsStart = now
    return
  }
  frameCount++
  const elapsed = now - fpsStart
  if (elapsed >= 500) {
    element('fps').textContent = String(Math.round(frameCount * 1000 / elapsed))
    diagnostics?.refresh()
    fpsStart = now
    frameCount = 0
  }
}

function update(now: number) {
  if (!view || state !== 'playing') return
  const render = drawDue(now)
  if (render && match.inCombat) diagnostics?.beginFrame(now)

  // Sample input and advance fixed ticks even on skipped refreshes.
  remainder += Math.max(0, Math.min(.25, (now - previous) / 1000))
  previous = now
  while (remainder >= tick && match.phase !== 'over') {
    simulate(view)
    remainder -= tick
  }

  if (match.phase === 'over') {
    view.draw(match.round, 1)
    return pause()
  }
  if (refreshShop) {
    if (match.buying) refreshShop()
    else closeShop()
  }
  if (render) draw(view, now)
  frame = requestAnimationFrame(update)
}

function enter(restart: boolean) {
  if (!view || !gl || gl.isContextLost() || document.querySelector('dialog[open]') || state === 'playing' ||
    (!restart && match.phase === 'over')) return
  if (restart) {
    match = newMatch(profile.mode)
    hud.reset()
    view.reset(match.round)
    remainder = 0
  }
  state = 'playing'
  document.body.dataset.state = state
  element('menu').hidden = true
  element('hud').hidden = false
  lockFailed = screenError = false
  controls.enter(match.round)
  updateAudio()
  drawDue = framePacer(profile.frameLimit)
  resetFrames()
  notice()
  previous = performance.now()
  frame = requestAnimationFrame(update)
}

function prepare(deploy: boolean) {
  if (!view || state !== 'playing' || !match.buying) return
  if (match.phase === 'live') {
    if (deploy) return
    controls.browse(true)
    refreshShop = openShop(shop, match, t, view.catalog, closeShop)
    return refreshShop()
  }
  if (deploy) return match.deploy()

  // This is a local match. Stop the preparation clock while the pointer
  // belongs to the shop and re-lock it only on an explicit user gesture.
  state = 'shopping'
  document.body.dataset.state = state
  resetDiagnostics()
  cancelAnimationFrame(frame)
  controls.leave()
  updateAudio()
  notice()
  openShop(shop, match, t, view.catalog, startNow => {
    shop.close()
    if (startNow) match.deploy()
    enter(false)
  })()
}

function closeShop() {
  refreshShop = undefined
  shop.close()
  controls.browse(false)
}

function pause() {
  if (state !== 'playing' && state !== 'shopping') return
  if (shop.open) shop.close()
  refreshShop = undefined
  state = 'paused'
  document.body.dataset.state = state
  resetDiagnostics()
  cancelAnimationFrame(frame)
  controls.leave()
  updateAudio()
  element('hud').hidden = true
  element('menu').hidden = false
  menu()
  const action = match.phase === 'over' ? rematch : resume
  action.focus({ preventScroll: true })
}

// Ask before a match in progress is given up.
function abandon(question: string, action: string, proceed: () => void) {
  if (match instanceof Tour || match.phase === 'over') return proceed()
  element('question').textContent = question
  button('abandon').textContent = action
  button('abandon').onclick = () => {
    confirm.close()
    proceed()
  }
  confirm.showModal()
}

for (const team of ['attacker', 'defender'] as const) {
  button(team).addEventListener('click', () => {
    side = team
    for (const choice of document.querySelectorAll<HTMLButtonElement>('#teams button')) {
      choice.setAttribute('aria-pressed', String(choice.id === side))
    }
  })
}
wins.addEventListener('change', () => {
  const target = Number(wins.value)
  if (!isWinTarget(target)) throw new RangeError(`Invalid match win target: ${wins.value}`)
  profile.winsRequired = target
  save()
  menu()
})
for (const { squad, select } of difficultyFields) {
  select.addEventListener('change', () => {
    if (!isDifficulty(select.value)) throw new RangeError(`Invalid difficulty for ${squad}: ${select.value}`)
    profile.difficulty[squad] = select.value
    save()
    notice()
  })
}

const maps = mapIds.map(id => {
  const option = document.createElement('label')
  option.innerHTML = `<input type="radio" name="map" value="${id}">
    <span>${groundPattern(levels[id])}<b data-text="${id}"></b><small data-text="${id}Place"></small></span>`
  const input = option.querySelector('input')!
  input.checked = id === profile.map
  input.addEventListener('change', () => {
    if (!input.checked) return
    profile.map = id
    save()
    load3D()
    menu()
  })
  return option
})
element('maps').append(...maps)

const showMode = bindModes(mode => {
  profile.mode = mode
  save()
  menu()
})
start.addEventListener('click', () => enter(true))
resume.addEventListener('click', () => enter(false))
rematch.addEventListener('click', () => abandon(t.askRestart, t.restart, () => enter(true)))
button('leave').addEventListener('click', () => abandon(t.askLeave, t.leave, () => {
  state = 'menu'
  document.body.dataset.state = state
  match = newMatch()
  view?.reset(match.round)
  resize()
  menu()
  start.focus({ preventScroll: true })
}))
button('sound').addEventListener('click', toggleSound)
button('retry').addEventListener('click', () => location.reload())
for (const opener of document.querySelectorAll<HTMLButtonElement>('[data-opens]')) {
  opener.addEventListener('click', () => document.querySelector<HTMLDialogElement>(`#${opener.dataset.opens}`)!.showModal())
}
button('fullscreen').hidden = !document.fullscreenEnabled
button('fullscreen').addEventListener('click', async () => {
  screenError = false
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch (error) {
    if (!(error instanceof DOMException || error instanceof TypeError)) throw error
    console.warn('Could not change Signal Break full screen mode', error)
    screenError = true
    notice()
  }
})
document.addEventListener('fullscreenchange', tools)
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
window.addEventListener('blur', pause)
window.addEventListener('pagehide', pause)

function resize() {
  if (!view || gl?.isContextLost()) return
  view.resize(profile.quality, profile.pixelCap)
  resetFrames()
  view.draw(match.round, state === 'menu' || match.phase === 'over' ? 1 : remainder / tick, state === 'menu')
}
window.addEventListener('resize', resize)
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  pause()
  menu()
})
canvas.addEventListener('webglcontextrestored', () => {
  // Three registers its restore listener after art loads. Let it rebuild
  // the render targets before the first redraw of the paused scene.
  requestAnimationFrame(resize)
  menu()
})

// Losing the context frees every buffer, texture and program of the old map
// at once, including those that only its compiled shaders still refer to.
async function recycle(context: WebGL2RenderingContext) {
  const extension = context.getExtension('WEBGL_lose_context')
  if (!extension) return
  const event = (type: string) => new Promise(resolve => canvas.addEventListener(type, resolve, { once: true }))
  const lost = event('webglcontextlost')
  extension.loseContext()
  await lost
  // Restoring is only allowed after the event has finished dispatching.
  await new Promise(resolve => setTimeout(resolve))
  const restored = event('webglcontextrestored')
  extension.restoreContext()
  await restored
}

// Loads run one at a time. Picking again meanwhile only changes the next one.
async function openMap(context: WebGL2RenderingContext, renderer: WebGLRenderer) {
  while (!view || map !== profile.map) {
    if (view) {
      view.dispose()
      view = undefined
      menu()
      await recycle(context)
    }
    const next = map = profile.map
    level = levels[next]
    const art = await loadArt(renderer, next)
    if (next !== profile.map) continue

    navigation = level.navigation()
    hud.open(level)
    match = newMatch()
    view = new View(renderer, art, level, profile.quality, profile.pixelCap)
    view.reset(match.round)
    view.draw(match.round, 1, true)
  }
}

const renderer = gl && new WebGLRenderer({ canvas, context: gl })
function load3D() {
  if (!gl || !renderer || loading || failed) return
  loading = true
  openMap(gl, renderer).catch(async (error: unknown) => {
    console.error(`Failed to initialize ${map}`, error)
    outdated = !await readsAssets()
    failed = true
  }).finally(() => {
    loading = false
    menu()
  })
}

localize()
load3D()
