import {
  FloatType, Material, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { sequence } from '../../src/ai/random.ts'
import { levels, type MapId } from '../../src/maps/index.ts'
import { loadArt } from '../../src/render/assets.ts'
import { gameDisplay, type Quality } from '../../src/render/quality.ts'
import { View } from '../../src/render/view.ts'
import type { Team } from '../../src/simulation/fighter.ts'
import { firearms } from '../../src/simulation/firearm.ts'
import type { Gear } from '../../src/simulation/inventory.ts'
import { Match } from '../../src/simulation/match.ts'
import { standingHeight } from '../../src/simulation/player.ts'
import type { Command } from '../../src/simulation/round.ts'

// The game without its menu, for tools that look at it. Every run starts from
// the same random numbers, so that its pictures can be compared.
Math.random = sequence(7)

export type Place = readonly [x: number, y: number, z: number]
export interface Shot {
  label: string
  eye: Place
  target: Place
}

const idle: Command = { forward: 0, right: 0, jump: false, walk: false, crouch: false, fire: false, aim: false, reload: false }

async function start(map: MapId, quality: Quality, side: Team) {
  const { canvas, gl } = gameDisplay(document.querySelector('canvas')!)
  if (!gl) throw new Error('No WebGL 2')
  const renderer = new WebGLRenderer({ canvas, context: gl }), level = levels[map], navigation = level.navigation()
  const match = new Match(side, (team, number, skill) => level.round(navigation, team, number, 3, skill), 3)
  const view = new View(renderer, await loadArt(renderer, map), level, quality)
  view.reset(match.round)
  match.deploy()
  return { canvas, gl, renderer, level, match, view }
}
let game: Awaited<ReturnType<typeof start>>

export async function open(map: MapId, quality: Quality, side: Team = 'attacker') {
  game = await start(map, quality, side)
}

// Advances the match by some ticks with the same keys held all the time.
export function play(ticks: number, input: Partial<Command> = {}) {
  const { match, view } = game
  for (let i = 0; i < ticks; i++) {
    view.capture(match.round)
    const shot = match.step({ ...idle, ...input })
    if (match.inCombat) view.stepEffects(match.round, shot)
  }
}

// Bots that see nobody stand still enough for pictures.
export function calm() {
  for (const bot of game.match.round.bots) bot.blindUntil = Infinity
}

// Puts something into the hands and waits until it is up.
export function equip(item: string) {
  const { inventory } = game.match.round, gun = Object.values(firearms).find(({ name }) => name === item)
  if (gun) inventory.issue(gun)
  else {
    if (item in inventory.counts) inventory.counts[item as keyof typeof inventory.counts] = 1
    inventory.equip(item as Gear)
  }
  if (!gun && inventory.held !== item) throw new Error(`Cannot hold ${item}`)
  play(64)
}

export function hideHands() {
  game.view['weapon'].pose = () => false
}

export function look([x, y, z]: Place, target: Place) {
  const { round } = game.match, { player } = round, [dx, dy, dz] = [target[0] - x, target[1] - y, target[2] - z]
  player.height = standingHeight
  Object.assign(player.position, { x, y: y - (player.eye.y - player.position.y), z })
  player.yaw = Math.atan2(dx, -dz)
  player.pitch = Math.atan2(dy, Math.hypot(dx, dz))
  game.view.capture(round)
}

// All views side by side in one picture, as a data URL.
export function sheet(shots: readonly Shot[], width: number, columns: number) {
  const { canvas, match, view } = game, height = Math.round(width * canvas.height / canvas.width), across = Math.min(columns, shots.length)
  const picture = document.createElement('canvas'), ink = picture.getContext('2d')!
  picture.width = across * width
  picture.height = Math.ceil(shots.length / across) * height
  ink.imageSmoothingQuality = 'high'
  ink.font = '600 15px system-ui'
  for (const [i, { label, eye, target }] of shots.entries()) {
    look(eye, target)
    // Shadows and culling settle with the second frame.
    for (let k = 0; k < 2; k++) view.draw(match.round, 1)
    const [x, y] = [i % across * width, Math.floor(i / across) * height]
    ink.drawImage(canvas, x, y, width, height)
    ink.fillStyle = '#000a'
    ink.fillRect(x, y, ink.measureText(label).width + 12, 22)
    ink.fillStyle = '#fff'
    ink.fillText(label, x + 6, y + 16)
  }
  return picture.toDataURL('image/jpeg', .88)
}

// In a colour that nothing else has, whatever shows the sky stands out.
export function plainSky() {
  game.view['world'].traverse(dome => {
    if (dome instanceof Mesh && dome.geometry instanceof SphereGeometry && dome.material instanceof ShaderMaterial)
      dome.material = new MeshBasicMaterial({ color: 0xff00ff, depthWrite: false, fog: false })
  })
}

export interface Finding {
  kind: 'hole' | 'black'
  // How much of a picture with 128 × 128 pixels it takes up.
  pixels: number
  eye: Place
  at: Place
}

// Draws where things are instead of what they look like.
const position = new ShaderMaterial({
  vertexShader: `varying vec3 at;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      at = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `varying vec3 at;
    void main() { gl_FragColor = vec4(at, 1.0); }`,
})

// Looks around from many places for the sky below the horizon, which is a hole,
// and for black patches between lit ones, which have no light of their own.
export function scan(eyes: readonly Place[]) {
  plainSky()
  const { renderer, view } = game, world = view['world'], side = 128, count = side * side
  const target = new WebGLRenderTarget(side, side), data = new Uint8Array(4 * count)
  const places = new WebGLRenderTarget(side, side, { type: FloatType }), place = new Float32Array(4)
  const findings: Finding[] = [], camera = new PerspectiveCamera(90, 1, .05, 4000), way = new Vector3()
  const toward = (pixel: number) => way.set(2 * (pixel % side + .5) / side - 1, 2 * (Math.floor(pixel / side) + .5) / side - 1, -1)
    .applyEuler(camera.rotation).normalize()
  const light = (i: number) => .2 * data[4 * i]! + .7 * data[4 * i + 1]! + .1 * data[4 * i + 2]!
  const sky = (i: number) => data[4 * i]! > 250 && data[4 * i + 1]! < 5 && data[4 * i + 2]! > 250
  const black = (i: number) => data[4 * i]! + data[4 * i + 1]! + data[4 * i + 2]! < 2

  for (const eye of eyes) for (const pitch of [-.55, .25, 1.05]) for (let quarter = 0; quarter < 4; quarter++) {
    camera.position.set(...eye)
    camera.rotation.set(pitch, quarter * Math.PI / 2 + pitch, 0, 'YXZ')
    camera.updateMatrixWorld()
    view['visibility'].update(camera)
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(world, camera)
    renderer.readRenderTargetPixels(target, 0, 0, side, side, data)

    const seen = new Uint8Array(count)
    for (const [kind, belongs, least] of [['hole', (i: number) => sky(i) && toward(i).y < -.06, 3], ['black', black, 10]] as const) {
      for (let first = 0; first < count; first++) {
        if (seen[first] || !belongs(first)) continue
        const patch: number[] = [], stack = [first]
        let rim = 0, around = 0
        seen[first] = 1
        for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
          patch.push(i)
          const x = i % side
          for (const [n, inside] of [[i - 1, x > 0], [i + 1, x < side - 1], [i - side, i >= side], [i + side, i < count - side]] as const) {
            if (!inside || seen[n]) continue
            if (belongs(n)) {
              seen[n] = 1
              stack.push(n)
            } else {
              rim++
              around += light(n)
            }
          }
        }
        // A dark corner has dark neighbours.
        if (patch.length < least || kind === 'black' && around / Math.max(1, rim) < 7) continue
        const [mx, my] = [patch.reduce((sum, i) => sum + i % side, 0), patch.reduce((sum, i) => sum + Math.floor(i / side), 0)]
          .map(sum => sum / patch.length) as [number, number]
        const off = (i: number) => Math.hypot(i % side - mx, Math.floor(i / side) - my)
        const middle = patch.reduce((best, i) => off(i) < off(best) ? i : best)
        let at = toward(middle).multiplyScalar(6).add(camera.position).toArray() as Place
        if (kind === 'black') {
          world.overrideMaterial = position
          renderer.setRenderTarget(places)
          renderer.clear()
          renderer.render(world, camera)
          renderer.readRenderTargetPixels(places, middle % side, Math.floor(middle / side), 1, 1, place)
          world.overrideMaterial = null
          at = [place[0]!, place[1]!, place[2]!]
        }
        findings.push({ kind, pixels: patch.length, eye, at })
      }
    }
  }
  renderer.setRenderTarget(null)
  target.dispose()
  places.dispose()
  return findings
}

// The material that a line of sight meets first. This takes long, so ask for a few only.
export function material(eye: Place, toward: Place) {
  const from = new Vector3(...eye), ray = new Raycaster(from, new Vector3(...toward).sub(from).normalize())
  // Whatever the last frame hid is on another layer.
  ray.layers.enableAll()
  const [hit] = ray.intersectObject(game.view['scenery'].group)
  return hit?.object instanceof Mesh && hit.object.material instanceof Material ? hit.object.material.name || 'unnamed' : 'nothing'
}

// The time of a frame in milliseconds, in four directions from the places that matter.
export function time(frames: number) {
  const { gl, level, match, renderer, view } = game, pixel = new Uint8Array(4), times: number[] = []
  const places = [...Object.values(level.spawns), ...Object.values(level.sites)]
  calm()
  renderer.info.autoReset = false
  renderer.info.reset()
  for (let i = 0; i < frames; i++) {
    const { x, y, z } = places[i % places.length]!, angle = Math.floor(i / places.length) * Math.PI / 2 + .3
    look([x, y + 1.6, z], [x + Math.sin(angle), y + 1.6, z - Math.cos(angle)])
    const before = performance.now()
    view.draw(match.round, 1)
    // Waits for the GPU. Timer queries would count earlier passes again on macOS.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    times.push(performance.now() - before)
  }
  const { calls, triangles } = renderer.info.render
  times.sort((a, b) => a - b)
  return { median: times[times.length >> 1]!, calls: calls / frames, triangles: triangles / frames }
}

// Plays rounds to their end and draws them. A single undefined number in a
// shader spreads through the bloom as black squares.
export function soak(rounds: number) {
  const { gl, match, view } = game, { drawingBufferWidth: w, drawingBufferHeight: h } = gl, data = new Uint8Array(4 * w * h), size = 8
  const over = () => match.phase === 'over'
  let frames = 0, squares = 0
  const plain = (left: number, top: number) => {
    for (let y = top; y < top + size; y++) for (let x = left; x < left + size; x++) {
      const i = 4 * (y * w + x)
      if (data[i] || data[i + 1] || data[i + 2]) return false
    }
    return true
  }
  for (let n = 0; n < rounds && !over(); n++) {
    match.deploy()
    const { round } = match
    for (let i = 0; i < 64 * 150 && match.round === round && !over(); i++) {
      play(1, { forward: i % 300 < 60 ? 1 : 0, fire: i % 200 > 170, jump: !round.human.health })
      if (i % 12) continue
      view.draw(match.round, 1)
      frames++
      if (i % 48) continue
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
      for (let y = size; y < h - size; y += size) for (let x = size; x < w - size; x += size) if (plain(x, y)) squares++
    }
  }
  return { rounds: match.history.length, frames, squares, error: gl.getError() }
}
