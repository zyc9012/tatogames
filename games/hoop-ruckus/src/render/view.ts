import {
  DirectionalLight, Fog, HemisphereLight, MathUtils, NeutralToneMapping, PCFShadowMap, PerspectiveCamera,
  PMREMGenerator, Quaternion, Scene, Vector3, WebGLRenderer, type Mesh, type Texture, type WebGLRenderTarget,
} from 'three'

import { scenes } from '../maps/scenes.ts'
import { dispose, type Effects, type Stage } from '../maps/stage.ts'
import { ballRadius } from '../simulation/ball.ts'
import { hangHoops, type Hoop } from '../simulation/hoops.ts'
import type { Cue, Match } from '../simulation/match.ts'
import type { Player } from '../simulation/player.ts'
import type { GearId } from '../simulation/gear.ts'
import { roster, type CourtId, type PlayerId, type TeamId } from '../simulation/roster.ts'
import { ready } from '../simulation/shooting.ts'
import { buildBall } from './ball.ts'
import { buildBeacon, buildFloat, buildMarker, buildMateMarker, buildSight, Particles, Shockwaves, Trail } from './effects.ts'
import { buildFigure } from './figure.ts'
import { takeOff, wear } from './gear.ts'
import { kitTexture } from './kit.ts'
import { poseFor, type Motion } from './poses.ts'
import { PropView } from './props.ts'
import { Rig } from './rig.ts'
import { SkillEffects, trails } from './skill-effects.ts'
import { themes } from './themes.ts'

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
// A team's colors, for confetti.
const kitColors = (team: TeamId) => [themes[team].base, themes[team].trim, themes[team].light].map(color => parseInt(color.slice(1), 16))
const water = [0x8fe9ee, 0xc9f8f6, 0x4fc3d0, 0xffffff]
const dust = [0xf3e4c8, 0xe6d3b0]

// The rings of up to four people, in the order they joined. The page repeats these colors.
const tints = [0xffe04d, 0xff8fd0, 0xb7f04a, 0xffffff]
// How far from mid-court the edge of the picture may reach, in metres.
const halfPan = 12.6
// The hoops as they start, for the main menu.
const display = hangHoops()
// Where a dunker's hands meet the rim, from the height of their feet.
const slam = ({ x, y, player }: Cue) => ({ x, y: y + player!.traits.height * 1.2 - 0.2 })

const spot = new Vector3()
const axis = new Vector3()
const turn = new Quaternion()

const resting: Motion = {
  action: 'free', attack: 'shove', t: 0, length: 1, crouched: false, speed: 0, running: false, stride: 0, clock: 0, airborne: false, rising: false,
  holding: false, guarding: false, cannonball: false, stairs: false, whirling: false, riding: false, pinned: false, carrying: false, mood: 'none', passed: 9,
}

// Cosmetic state per player that the simulation has no use for.
interface Actor {
  rig: Rig
  stride: number
  passed: number
  joy: number
  float: Mesh
  gear: readonly GearId[]
  worn: Mesh[]
}

// Somebody to draw, in whichever team's kit they are playing for.
export interface Cast { id: PlayerId; team: TeamId; gear?: readonly GearId[] }

const cast = (match: Match, { side, traits, gear }: Player): Cast => ({ id: traits.id, team: side === 0 ? match.home : match.away, gear })

export class View {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(31, 1, 0.3, 320)
  private sun = new DirectionalLight()
  private ambient = new HemisphereLight()
  // The court asked for, and the one that has been built.
  private court: CourtId | null = null
  private built: CourtId | null = null
  private stage: Stage | null = null
  private glow: WebGLRenderTarget | null = null
  // Players are built the first time they are needed.
  private actors = new Map<string, Actor>()
  private kits = new Map<TeamId, Texture>()
  private ball = buildBall()

  private particles = new Particles()
  private waves = new Shockwaves()
  private trail = new Trail()
  private skills = new SkillEffects()
  private props = new PropView()
  private markers = tints.map(buildMarker)
  private helpers = [buildMateMarker(), buildMateMarker()]
  private beacons = display.map(buildBeacon)
  private sights = tints.map(buildSight)

  private width = 1
  private height = 1
  private clock = 0
  private focus = 0
  // Half the width of the picture at mid-court, in metres.
  private span = 0
  private shake = 0
  private zoom = 0
  private cheer = 0.12
  private hot = false

  private effects: Effects = {
    particles: this.particles, waves: this.waves,
    shake: amount => { this.shake = Math.max(this.shake, amount) },
    cheer: amount => { this.cheer = Math.max(this.cheer, amount) },
  }

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true })
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0005
    this.sun.shadow.normalBias = 0.03
    Object.assign(this.sun.shadow.camera, { left: -15, right: 15, top: 11, bottom: -11, near: 5, far: 60 })
    this.scene.add(
      this.sun, this.sun.target, this.ambient, this.ball, this.particles.mesh, this.waves.group, this.trail.mesh, this.skills.group, this.props.group,
      ...this.markers.map(({ group }) => group), ...this.helpers, ...this.sights, ...this.beacons,
    )
    this.resize()
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.renderer.domElement
    if (!width || !height) return

    this.width = width
    this.height = height
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3_200_000 / (width * height))))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
  }

  // Fetches and builds a court, and takes down the last one. If somebody picks
  // another before it arrives, only the latest choice is kept.
  async visit(court: CourtId) {
    if (court === this.court) return
    this.court = court
    const { build } = await scenes[court]().catch(error => {
      if (court === this.court) this.court = null
      throw error
    })
    if (court !== this.court) return

    if (this.stage) {
      this.scene.remove(this.stage.group)
      dispose(this.stage)
    }
    const stage = this.stage = build()
    this.built = court
    const { ambient: [above, below], fog, exposure } = stage.light

    // Light everything with the same sky the player sees.
    const sky = new Scene()
    sky.add(stage.sky)
    const pmrem = new PMREMGenerator(this.renderer)
    // Freeing only the texture would leave the target it was drawn into behind.
    this.glow?.dispose()
    this.glow = pmrem.fromScene(sky, 0, 1, 400)
    this.scene.environment = this.glow.texture
    pmrem.dispose()
    stage.group.add(stage.sky)

    this.scene.fog = new Fog(...fog)
    this.renderer.toneMappingExposure = exposure
    this.sun.color.set(stage.light.sun.color)
    this.ambient.color.set(above)
    this.ambient.groundColor.set(below)
    this.scene.add(stage.group)
  }

  // Whether this court is the one on screen.
  showing(court: CourtId) {
    return this.stage !== null && this.court === court && this.built === court
  }

  private actor({ id, team }: Cast) {
    const key = `${team} ${id}`
    const known = this.actors.get(key)
    if (known) return known

    if (!this.kits.has(team)) this.kits.set(team, kitTexture(team))
    const rig = new Rig(buildFigure(roster[id], this.kits.get(team)!))
    const float = buildFloat()
    this.scene.add(rig.figure.root, float)
    const actor: Actor = { rig, stride: 0, passed: 9, joy: 0, float, gear: [], worn: [] }
    this.actors.set(key, actor)
    return actor
  }

  // Leaves only these players on the court, wearing what they should.
  private cast(all: readonly Cast[]) {
    const on = new Set(all.map(one => this.dress(one)))
    for (const actor of this.actors.values()) {
      actor.rig.figure.root.visible = on.has(actor)
      actor.float.visible = false
    }
  }

  private dress(one: Cast) {
    const actor = this.actor(one)
    const { gear = [] } = one
    if (gear.join() === actor.gear.join()) return actor
    takeOff(actor.worn)
    actor.worn = wear(actor.rig.figure, gear)
    actor.gear = gear
    return actor
  }

  private draw() {
    const { stage } = this
    if (!stage) return
    const dim = stage.dim?.() ?? 1
    this.sun.intensity = stage.light.sun.intensity * dim
    this.ambient.intensity = stage.light.ambient[2] * dim
    this.scene.environmentIntensity = stage.light.environment * dim
    this.camera.updateProjectionMatrix()
    this.renderer.render(this.scene, this.camera)
  }

  // Where a point on the court appears, in CSS pixels.
  project(x: number, y: number, z: number) {
    spot.set(x, y, z).project(this.camera)
    return { x: (spot.x + 1) / 2 * this.width, y: (1 - spot.y) / 2 * this.height }
  }

  // The chosen pair show off on the main menu, the person's player in front with the ball.
  home(seconds: number, pair: readonly Cast[], dt: number) {
    this.clock = seconds
    const aspect = this.width / this.height
    const portrait = aspect < 1
    const sway = reduceMotion.matches ? 0 : Math.sin(seconds * 0.35) * 0.12

    if (!this.stage) return
    this.cast(pair)
    const marker = this.markers[0]!
    pair.forEach((one, i) => {
      const { rig } = this.actor(one)
      const dribbling = i === 0
      rig.pose(poseFor({ ...resting, clock: seconds + i * 1.7, holding: dribbling }), dt, 10)
      rig.place(dribbling ? 0.75 : -0.62, 0, dribbling ? 0.35 : -0.35, dribbling ? -0.42 : 0.3)

      if (!dribbling) {
        rig.reach('R', null, dt)
        rig.reach('L', null, dt)
        return
      }
      marker.group.position.set(0.75, 0, 0.35)
      marker.ring.rotation.y = -0.42
      marker.ring.scale.setScalar(1)
      const beat = seconds * 1.75 % 1
      const s = 1 - Math.abs(1 - 2 * beat)
      const top = roster[one.id].height * 0.5
      const facing = -0.42
      this.ball.position.set(
        0.75 + Math.sin(facing) * 0.34 - Math.cos(facing) * 0.4, top - (top - ballRadius) * (0.55 * s + 0.45 * s * s),
        0.35 + Math.cos(facing) * 0.34 + Math.sin(facing) * 0.4,
      )
      this.ball.rotation.set(seconds * 2.4, 0, 0.4)
      rig.reach('R', { x: this.ball.position.x, y: Math.max(this.ball.position.y + ballRadius, top * 0.84), z: this.ball.position.z }, dt)
      rig.reach('L', null, dt)
    })

    this.skills.hide()
    this.props.hide()
    this.hang(display, dt)
    this.stage.update(null, seconds, dt, this.effects)
    // The ring is enough up close, where the arrow would cover the title.
    for (const { group } of this.markers) group.visible = group === marker.group
    marker.chevron.visible = false
    for (const part of [...marker.arcs, marker.pointer]) part.material.color.set(marker.tint)
    for (const mesh of [...this.helpers, ...this.sights, this.trail.mesh]) mesh.visible = false
    this.particles.mesh.visible = this.waves.group.visible = false
    this.stage.crowd.update(seconds, 0.12)

    const halfView = portrait ? Math.max(0.24, 0.2 / aspect) : Math.max(0.235, 0.33 / aspect)
    this.camera.fov = 2 * MathUtils.radToDeg(Math.atan(halfView))
    this.camera.position.set(Math.sin(sway) * 7.4, 1.5, Math.cos(sway) * 7.4)
    this.camera.lookAt(0, 1.22, 0)
    this.camera.setViewOffset(this.width, this.height, portrait ? 0 : -this.width * 0.2, this.height * (portrait ? 0.15 : -0.01), this.width, this.height)
    this.aimSun(0)
    this.draw()
  }

  private aimSun(x: number) {
    this.sun.target.position.set(x, 0, -1)
    this.sun.position.copy(this.stage!.light.sun.direction).multiplyScalar(30).add(this.sun.target.position)
  }

  // Clears leftovers from the last match and faces the tip-off.
  begin(match: Match) {
    this.focus = this.span = 0
    this.shake = this.zoom = 0
    this.cheer = 0.35
    this.hot = false
    this.particles.clear()
    this.cast(match.players.map(player => cast(match, player)))
    for (const player of match.players) {
      const actor = this.actor(cast(match, player))
      Object.assign(actor, { stride: 0, passed: 9, joy: 0 })
      actor.rig.snap(poseFor(resting))
    }
  }

  // Answers one event from the simulation with effects.
  react(cue: Cue, match: Match) {
    const { particles, waves } = this
    const floor = { x: cue.x, y: 0.06, z: cue.z }
    const team = cue.player?.side === 1 ? match.away : match.home
    this.stage?.react?.(cue, match, this.effects)

    switch (cue.type) {
      case 'land':
        particles.burst(floor, cue.power > 1 ? 12 : 5, dust, { size: 0.075, up: 0.7, out: 1.7, life: 0.45, weight: -0.4 })
        break
      case 'bounce':
        if (cue.power > 4) particles.burst(floor, 4, dust, { size: 0.045, up: 0.5, out: 0.9, life: 0.3, weight: -0.3 })
        break
      case 'hop':
        particles.burst({ x: cue.x, y: cue.y + 0.05, z: cue.z }, 9, [0xffffff, 0xf3e4c8], { size: 0.06, up: -0.4, out: 2, life: 0.3, weight: 0 })
        break
      case 'stomp':
        waves.add(cue.x, cue.z, 1.6, 0xfff2d9)
        particles.burst(floor, 18, dust, { size: 0.09, up: 1.4, out: 3, life: 0.45, weight: 2 })
        this.shake = Math.max(this.shake, 0.1)
        break
      case 'launch':
        particles.burst(floor, 14, [0xffffff, 0xe8f6ff], { size: 0.08, up: 5, out: 1, life: 0.5, weight: 6 })
        break
      case 'sneeze':
        particles.burst({ x: cue.x, y: 1.5, z: cue.z }, 16, [0xffe27a, 0xfff3b8, 0xffd23d], { size: 0.06, up: 0.8, out: 1.6, life: 1, weight: -0.2 })
        break
      case 'bag':
        particles.burst(floor, 18, [0xd8bd8d, 0xc7a877, 0xf3e4c8], { size: 0.085, up: 1.8, out: 2.6, life: 0.5, weight: 3 })
        waves.add(cue.x, cue.z, 1.2, 0xf3e4c8)
        this.shake = Math.max(this.shake, 0.1)
        break
      case 'toll':
        waves.add(cue.x, cue.z, 3.4, 0xf0b566, 0.6)
        waves.add(cue.x, cue.z, 2.2, 0xffe2b0, 0.45)
        this.shake = Math.max(this.shake, 0.14)
        break
      case 'encore':
        particles.burst(cue, 26, [0xffd75e, 0xe04f63, 0x6fd3d0, 0xffffff], { size: 0.06, up: 3, out: 2.6, life: 0.9, weight: 5 })
        this.cheer = 1
        break
      case 'scorch':
        particles.burst(cue.player!.carry(), 18, [0xff7a1f, 0xffd23d, 0xff4a1a], { size: 0.055, up: 3, out: 2.4, life: 0.45 })
        break
      case 'prick':
        particles.burst({ x: cue.x, y: cue.y + 1, z: cue.z }, 14, [0x7a4fb0, 0x563383, 0xffffff], { size: 0.05, up: 2.2, out: 2.8, life: 0.4, weight: 4 })
        break
      case 'tune':
        for (const player of match.players) {
          if (player.side === cue.player!.side) particles.burst({ x: player.x, y: player.traits.height, z: player.z }, 9, [0xffc93c, 0x3fe0f5, 0xff6fa8], { size: 0.075, up: 2.4, out: 1, life: 0.9, weight: 1 })
        }
        break
      case 'teamup':
        waves.add(cue.x, cue.z, 1.3, 0xffe04d)
        this.cheer = Math.max(this.cheer, 0.6)
        break
      case 'fling':
        waves.add(cue.x, cue.z, 1.7, 0xffffff)
        particles.burst({ x: cue.x, y: cue.y, z: cue.z }, 18, [0xffffff, 0xffe04d], { size: 0.07, up: 2.5, out: 2.4, life: 0.5, weight: 3 })
        this.cheer = 1
        break
      case 'thud':
        particles.burst(floor, 8, dust, { size: 0.07, up: 0.8, out: 1.6, life: 0.4, weight: -0.3 })
        break
      case 'incoming': this.cheer = Math.max(this.cheer, 0.8); break
      case 'ringed':
        waves.add(cue.x, cue.z, 1.2, 0xff8fae)
        particles.burst({ x: cue.x, y: 1.1, z: cue.z }, 16, [0xff8fae, 0xffd66b, 0xffffff], { size: 0.06, up: 2.2, out: 2.6, life: 0.6 })
        this.cheer = Math.max(this.cheer, 0.8)
        break
      case 'wriggle': case 'freed':
        particles.burst({ x: cue.x, y: cue.y, z: cue.z }, cue.type === 'freed' ? 16 : 4, [0xffb3c6, 0xffffff], { size: 0.05, up: 2, out: 2, life: 0.4 })
        break
      case 'plugged': case 'popped':
        this.ring(match, cue)?.hit(1)
        particles.burst(cue, 14, [0x35b0a7, 0xfff4dc], { size: 0.06, up: 2, out: 2.4, life: 0.6 })
        break
      case 'boing': case 'boost':
        waves.add(cue.x, cue.z, 1.4, cue.type === 'boing' ? 0x8fd0ff : 0xffd66b)
        break
      case 'burst':
        particles.burst({ ...floor, y: 0.3 }, 30, [0x3f97d4, 0xfff4dc, 0xffc94a], { size: 0.08, up: 4, out: 4, life: 0.7 })
        this.shake = Math.max(this.shake, 0.08)
        break
      case 'crash': case 'wreck':
        particles.burst({ ...floor, y: 0.9 }, cue.type === 'wreck' ? 60 : 22, [0xff8fae, 0xfff4dc, 0x8fd8c8, 0xe0a860, 0xe2453c], { size: 0.1, up: cue.type === 'wreck' ? 6 : 3, out: 3.4, life: 1, weight: 11 })
        waves.add(cue.x, cue.z, cue.type === 'wreck' ? 2.6 : 1.5, 0xffb3c6)
        this.shake = Math.max(this.shake, cue.type === 'wreck' ? 0.24 : 0.14)
        this.cheer = 1
        break
      case 'lunge': case 'spin':
        particles.burst(floor, 6, dust, { size: 0.07, up: 0.6, out: 1.4, life: 0.4, weight: -0.4 })
        break
      case 'hit':
        particles.burst({ ...floor, y: 1.1 }, 12, [0xffe04d, 0xfff6d8, 0xff8a3d], { size: 0.065, up: 2.6, out: 3.6, life: 0.4 })
        this.shake = Math.max(this.shake, cue.power * 0.013)
        break
      case 'slam':
        particles.burst({ ...floor, y: 0.8 }, 26, [...water, 0x2fb5b0], { size: 0.085, up: 3.4, out: 2.8, life: 0.7 })
        waves.add(cue.x, cue.z, 1.3, 0xc9f8f6)
        this.shake = Math.max(this.shake, 0.14)
        break
      case 'block':
        particles.burst(this.ball.position, 14, [0xffffff, 0xffe04d], { size: 0.06, up: 2, out: 3.4, life: 0.4 })
        this.shake = Math.max(this.shake, 0.09)
        this.cheer = Math.max(this.cheer, 0.75)
        break
      case 'ankles':
        waves.add(cue.x, cue.z, 1.2, 0xffe04d)
        this.cheer = Math.max(this.cheer, 0.7)
        break
      case 'shoot':
        this.hot = cue.power === 1
        break
      case 'swish': this.ring(match, cue)?.hit(1); break
      case 'rim': case 'board': this.ring(match, cue)?.rattle(cue.power); break
      case 'leap':
        waves.add(cue.x, cue.z, cue.power ? 1.7 : 0.8, cue.power ? 0x8fe9ee : 0xfff6d8)
        particles.burst(floor, cue.power ? 24 : 8, cue.power ? water : dust, { size: 0.08, up: cue.power ? 3.5 : 0.8, out: 2, life: 0.6, weight: cue.power ? 9 : -0.3 })
        this.hot = cue.power === 1
        break
      case 'dunk':
        this.ring(match, slam(cue))?.hit(2)
        this.shake = Math.max(this.shake, 0.16)
        this.zoom = 1
        break
      case 'cannonball':
        this.ring(match, slam(cue))?.hit(2.6)
        for (const [up, out] of [[8, 3.2], [5, 5.5], [2.6, 7.5]] as const) particles.burst({ ...floor, y: 0.3 }, 34, water, { size: 0.12, up, out, life: 1, weight: 13 })
        waves.add(cue.x, cue.z, 4.6, 0x8fe9ee, 0.7)
        waves.add(cue.x, cue.z, 3, 0xffffff, 0.5)
        this.shake = 0.36
        this.zoom = 1.5
        break
      case 'score': case 'stack': {
        this.cheer = 1
        this.ring(match, cue)?.hit(0.8)
        particles.burst({ x: cue.x, y: cue.y - 0.3, z: 0 }, 14, kitColors(cue.power === 0 ? match.home : match.away), { size: 0.06, up: 2.4, out: 2.2, life: 0.8 })
        for (const player of match.players) if (player.side === cue.power) this.actor(cast(match, player)).joy = 1.15
        break
      }
      case 'pass': case 'lob':
        this.actor(cast(match, cue.player!)).passed = 0
        break
      case 'skill':
        waves.add(cue.x, cue.z, 1.5, 0x8ff5ff)
        particles.burst({ ...floor, y: 0.5 }, 16, [...water, ...kitColors(team)], { size: 0.065, up: 3.4, out: 2.2, life: 0.6 })
        this.cheer = Math.max(this.cheer, 0.6)
        this.hot = true
        break
      case 'skim':
        waves.add(cue.x, cue.z, 1.1, 0xc9f8f6)
        particles.burst(floor, 20, water, { size: 0.07, up: 4.2, out: 1.8, life: 0.6, weight: 12 })
        break
      case 'loose':
        particles.burst(cue, 14, [0xff8a3d, 0xffe04d, 0xffffff], { size: 0.06, up: 2.4, out: 2.6, life: 0.5 })
        this.shake = Math.max(this.shake, 0.08)
        this.cheer = Math.max(this.cheer, 0.7)
        break
      case 'clank': particles.burst(floor, 5, dust, { size: 0.05, up: 0.6, out: 1.2, life: 0.35, weight: -0.3 }); break
      case 'grab': this.ring(match, slam(cue))?.rattle(6); break
      case 'hung': case 'stolen':
        this.ring(match, cue)?.hit(1.2)
        particles.burst(cue, cue.type === 'stolen' ? 26 : 14, kitColors(cue.power === 0 ? match.home : match.away), { size: 0.065, up: 3, out: 2.6, life: 0.8 })
        this.cheer = Math.max(this.cheer, cue.type === 'stolen' ? 1 : 0.7)
        break
      case 'half': this.cheer = 0.8; break
      case 'buzzer': this.cheer = 1; break
    }
  }

  play(match: Match, dt: number) {
    if (!this.stage) return
    this.clock += dt
    const { lag } = match
    const { holder } = match

    for (const player of match.players) this.animate(player, match, dt, lag)

    // The free ball is drawn where it will be by now, which hides the simulation's fixed steps.
    const { ball } = match
    const drift = holder ? 0 : lag
    const before = spot.copy(this.ball.position)
    this.ball.position.set(ball.x + ball.vx * drift, Math.max(ballRadius, ball.y + ball.vy * drift), ball.z + ball.vz * drift)
    axis.set(this.ball.position.z - before.z, 0, before.x - this.ball.position.x)
    const rolled = axis.length()
    if (rolled > 1e-5 && rolled < 1) {
      // Shots carry backspin. Everything else rolls the way it is going.
      const way = !holder && ball.flight === 'shot' && !ball.touched ? -0.75 : 1
      this.ball.quaternion.premultiply(turn.setFromAxisAngle(axis.normalize(), way * rolled / ballRadius * 0.6))
    }

    const flying = !holder && ball.flight === 'shot' && !ball.touched
    const cannonball = match.players.some(player => player.leap?.cannonball)
    const surging = match.players.some(player => player.action === 'charge')
    const skill = match.shot?.skill ?? null
    if (!flying && !cannonball && !surging) this.hot = false
    // A Cloudburst sheds rain all the way down.
    if (flying && skill === 'cloudburst' && ball.vy < 1 && dt > 0) {
      this.particles.burst(this.ball.position, 2, water, { size: 0.05, up: 0.4, out: 0.7, life: 0.5, weight: 6 })
    }
    this.trail.update(dt, this.hot ? this.ball.position : null, skill && trails[skill] ? trails[skill] : cannonball || surging || skill ? 0x8fe9ee : 0xffd23d)

    this.mark(match, lag)
    this.skills.update(match, this.clock)
    this.props.update(match, this.clock, dt, reduceMotion.matches)
    this.particles.mesh.visible = this.waves.group.visible = true
    this.particles.update(dt)
    this.waves.update(dt)
    this.hang(match.hoops, dt)
    this.stage.update(match, this.clock, dt, this.effects)

    this.cheer += ((match.winner !== null ? 0.9 : 0.12) - this.cheer) * (1 - Math.exp(-1.1 * dt))
    this.stage.crowd.update(this.clock, this.cheer)
    this.follow(match, dt)
    this.draw()
  }

  // The hoop closest to where something happened.
  private ring(match: Match, at: { x: number; y: number }) {
    const near = match.stack(at.x > 0 ? 0 : 1).reduce<Hoop | null>((a, b) => a && Math.abs(a.y - at.y) <= Math.abs(b.y - at.y) ? a : b, null)
    return near && this.stage!.rings[near.id]!
  }

  private hang(hoops: readonly Hoop[], dt: number) {
    for (const hoop of hoops) {
      const { group, update } = this.stage!.rings[hoop.id]!
      const beacon = this.beacons[hoop.id]!
      const down = hoop.loose && hoop.y < 0.4
      group.position.set(hoop.x, hoop.y, hoop.z)

      // The bracket points at the boards while it hangs and at whoever carries it.
      if (hoop.perch) group.rotation.set(0, hoop.x > 0 ? 0 : Math.PI, 0)
      else if (hoop.carrier) group.rotation.set(0, hoop.carrier.facing + Math.PI / 2, 0)
      else group.rotation.set(down ? 0 : hoop.age * 7, hoop.id * 1.7, 0)
      update(dt, hoop.perch ? hoop.wear : 0, down)

      beacon.visible = down
      beacon.position.set(hoop.x, 0.75 + (reduceMotion.matches ? 0 : 0.08 * Math.sin(this.clock * 6 + hoop.id)), hoop.z)
    }
  }

  private animate(player: Player, match: Match, dt: number, lag: number) {
    const actor = this.actor(cast(match, player))
    const { rig } = actor
    const { holder } = match
    const holding = holder === player
    const speed = Math.hypot(player.vx, player.vz)
    const grounded = player.y < 0.02

    if (grounded) {
      const before = Math.floor(actor.stride / Math.PI)
      actor.stride = (actor.stride + speed * dt * 3.5 / player.traits.height) % (Math.PI * 2)
      // Each running footfall kicks up a little dust.
      if (player.running && Math.floor(actor.stride / Math.PI) !== before) {
        this.particles.burst({ x: player.x, y: 0.05, z: player.z }, 3, dust, { size: 0.05, up: 0.5, out: 0.8, life: 0.32, weight: -0.3 })
      }
    }
    actor.passed += dt
    actor.joy = Math.max(0, actor.joy - dt)

    let mood: Motion['mood'] = 'none'
    if (match.winner !== null) mood = match.winner === player.side ? 'joy' : 'gloom'
    else if (actor.joy > 0 && speed < 1) mood = 'joy'

    rig.pose(poseFor({
      action: player.action, attack: player.attack, t: player.t + lag, length: player.length, crouched: player.crouch > 0, speed, running: player.running, stride: actor.stride, clock: this.clock + player.index * 2.3,
      airborne: !grounded, rising: player.vy > 0, holding, guarding: holder !== null && holder.side !== player.side,
      cannonball: player.leap?.cannonball ?? false, stairs: player.leap?.stairs ?? false,
      whirling: player.action === 'charge' && player.traits.skill === 'spincycle', riding: player.ride !== null, pinned: player.ring !== null, carrying: player.above !== null, mood, passed: actor.passed,
    }), dt, player.action === 'attack' ? 42 : 22)

    const x = player.x + player.vx * lag
    const z = player.z + player.vz * lag
    // The step of a trolley is a little off the floor.
    rig.place(x, player.y + (player.ride ? 0.205 : 0), z, player.facing)
    this.hands(rig, player, match, dt)

    actor.float.visible = player.shield > 0
    if (actor.float.visible) {
      actor.float.position.set(x, player.y + player.traits.height * 0.47, z)
      actor.float.rotation.set(0.1 * Math.sin(this.clock * 5), this.clock * 2, 0)
      const fade = Math.min(1, player.shield * 5)
      actor.float.scale.setScalar((0.8 + 0.2 * player.traits.height / 1.9) * fade)
    }
  }

  // Puts the hands on the ball: over it to dribble, either side to hold or catch it.
  private hands(rig: Rig, player: Player, match: Match, dt: number) {
    const { ball, holder } = match
    const sin = Math.sin(player.facing)
    const cos = Math.cos(player.facing)

    if (player.ring) {
      rig.reach('R', null, dt)
      rig.reach('L', null, dt)
      return
    }
    if (player.hoop || player.prop) {
      this.cradle(rig, player.carryHoop(), sin, cos, dt, player.prop?.kind === 'parasol' ? 0.05 : 0.33)
      return
    }
    if (player.ride && holder !== player) {
      // One hand at each end of the bar.
      for (const [side, out] of [['R', -0.27], ['L', 0.27]] as const) {
        rig.reach(side, { x: player.x + sin * 0.1 + cos * out, y: 1.07, z: player.z + cos * 0.1 - sin * out }, dt, 40)
      }
      return
    }
    if (holder === player && player.action !== 'hang') {
      const dribbling = player.y < 0.02 && !player.ride && (player.action === 'free' || player.action === 'pass')
      if (dribbling) {
        const top = { x: ball.x, y: Math.max(ball.y + ballRadius * 0.95, player.traits.height * 0.42), z: ball.z }
        rig.reach('R', player.hand > 0 ? top : null, dt)
        rig.reach('L', player.hand > 0 ? null : top, dt)
        return
      }
      if (player.action === 'dunk') {
        rig.reach('R', { x: ball.x - sin * 0.05, y: ball.y + ballRadius * 0.4, z: ball.z - cos * 0.05 }, dt, 40)
        rig.reach('L', null, dt)
        return
      }
      this.cradle(rig, ball, sin, cos, dt)
      return
    }

    // Get both hands up for a pass on its way.
    const incoming = holder === null && ball.flight === 'pass' && !ball.touched && match.last?.side === player.side && match.last !== player
    if (incoming && player.distance(ball) < 1.9 && ball.y < player.reach + 0.3) this.cradle(rig, ball, sin, cos, dt)
    else {
      rig.reach('R', null, dt)
      rig.reach('L', null, dt)
    }
  }

  private cradle(rig: Rig, ball: { x: number; y: number; z: number }, sin: number, cos: number, dt: number, grip = ballRadius * 0.86) {
    rig.reach('R', { x: ball.x - cos * grip, y: ball.y - 0.03, z: ball.z + sin * grip }, dt, 40)
    rig.reach('L', { x: ball.x + cos * grip, y: ball.y - 0.03, z: ball.z - sin * grip }, dt, 40)
  }

  // A ring under everybody a person plays, and a dashed one under whoever helps them.
  private mark(match: Match, lag: number) {
    const people = match.stopped ? [] : match.people.map(index => match.players[index]!)
    this.markers.forEach(({ group, ring, arcs, pointer, chevron, tint }, i) => {
      const me = people[i]
      const sight = this.sights[i]!
      const goal = me?.action === 'shoot' && match.holder === me ? match.target(me.side, me.high) : null
      sight.visible = goal !== null
      if (goal) sight.position.set(goal.x, goal.y, goal.z)
      group.visible = me !== undefined
      if (!me) return

      const holding = match.holder === me
      const primed = holding && ready(match, me)
      const pulse = reduceMotion.matches ? 1 : 1 + 0.06 * Math.sin(this.clock * (primed ? 26 : 5))
      group.position.set(me.x + me.vx * lag, 0, me.z + me.vz * lag)
      ring.rotation.y = me.facing
      ring.scale.setScalar(pulse)
      arcs.forEach((arc, step) => arc.material.color.set(holding && (step < me.steps || me.primed) ? 0x3fe0f5 : tint))
      pointer.material.color.set(primed ? 0x3fe0f5 : tint)

      // With more people than one, the page puts a numbered tag there instead.
      const head = me.above ?? me
      chevron.visible = people.length === 1
      chevron.position.y = head.y + head.traits.height * 1.02 + 0.5 + (reduceMotion.matches ? 0 : 0.05 * Math.sin(this.clock * 5))
    })

    const mates = people.map(me => match.mate(me)).filter(mate => !match.plays(mate))
    this.helpers.forEach((ring, i) => {
      const mate = mates[i]
      ring.visible = mate !== undefined
      if (mate) ring.position.set(mate.x + mate.vx * lag, 0.024, mate.z + mate.vz * lag)
    })
  }

  private follow(match: Match, dt: number) {
    const aspect = this.width / this.height
    const portrait = aspect < 1
    const people = match.people.map(index => match.players[index]!)
    const { ball } = match

    // Everybody a person plays stays on screen wherever the ball goes. The view widens as
    // they drift apart from it, and favors the people once they no longer all fit.
    const far = 18.8
    const depth = (z: number) => (18.4 - 0.943 * z) / 19
    const base = Math.max(portrait ? 4.9 : 6.4, far * Math.tan(MathUtils.degToRad(15.5)) * aspect)
    const [left, right] = [Math.min(...people.map(({ x }) => x)), Math.max(...people.map(({ x }) => x))]
    const back = Math.min(...[...people, ball].map(({ z }) => depth(z)))
    const all = people.length ? ((Math.max(right, ball.x) - Math.min(left, ball.x)) / 2 + 1.6) / back : 0
    const crowd = people.length > 1 ? ((right - left) / 2 + 1.4) / back : 0
    const wide = MathUtils.clamp(all, base, Math.max(crowd, base * (portrait ? 1.45 : 1.2)))
    this.span = this.span && dt ? this.span + (wide - this.span) * (1 - Math.exp(-2.6 * dt)) : wide

    // Hold back so that neither end of the pool runs off the screen.
    const half = this.span
    const limit = Math.max(0, halfPan - half)
    const room = Math.max(0.5, half * back - 1)
    // Between these the camera can stand without losing anybody. The sides only cross
    // while the picture is still widening, and then it stays in the middle.
    const middle = (left + right) / 2
    const hold = (at: number, share: number) => people.length
      ? MathUtils.clamp(at, Math.min(middle, right - room * share), Math.max(middle, left + room * share)) : at
    const lean = hold(people.length ? ball.x * 0.6 + middle * 0.4 : ball.x, 0.8)
    this.focus += (MathUtils.clamp(lean, -limit, limit) - this.focus) * (1 - Math.exp(-4.2 * dt))
    this.focus = hold(this.focus, 1)

    this.zoom = Math.max(0, this.zoom - dt * 2.2)
    this.shake *= Math.exp(-7 * dt)
    const close = reduceMotion.matches ? 0 : Math.sin(Math.min(1, this.zoom) * Math.PI / 2) * 0.1
    const jolt = reduceMotion.matches ? 0 : this.shake

    this.camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.max(Math.tan(MathUtils.degToRad(15.5)), half / far / aspect) * (1 - close)))
    this.camera.position.set(
      this.focus + jolt * Math.sin(this.clock * 71), 7.5 + jolt * Math.sin(this.clock * 83 + 1), 17.2,
    )
    this.camera.lookAt(this.focus, 1.2, -0.7)

    // On a floor that leans, the floor stays put and everything else tips the other way.
    const slope = this.stage?.lean?.() ?? 0
    if (slope) {
      turn.setFromAxisAngle(axis.set(0, 0, 1), slope)
      this.camera.position.applyQuaternion(turn)
      this.camera.quaternion.premultiply(turn)
    }
    this.camera.setViewOffset(this.width, this.height, 0, this.height * (portrait ? 0.14 : 0), this.width, this.height)
    this.aimSun(this.focus * 0.5)
  }
}
