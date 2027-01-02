import {
  MathUtils, Mesh, NeutralToneMapping, PerspectiveCamera, Points, Scene, Sprite, Vector3, type WebGLRenderer,
} from 'three'
import type { Point, Solid } from '../maps/geometry.ts'
import type { Level } from '../maps/level.ts'
import type { Scenic, Stage } from '../maps/stage.ts'
import { deviceTime } from '../simulation/device.ts'
import { teamSize, type Team } from '../simulation/fighter.ts'
import { firearms } from '../simulation/firearm.ts'
import { burstLife } from '../simulation/grenades.ts'
import { tick } from '../simulation/player.ts'
import type { Round, Shot } from '../simulation/round.ts'
import { Weapon } from './actors.ts'
import type { Art } from './assets.ts'
import { Brass } from './brass.ts'
import { catalog } from './catalog.ts'
import { allyMarker, sample, Soldier } from './characters/soldier.ts'
import { contactShadows } from './contact.ts'
import { DeathCamera } from './death.ts'
import { Disruptor, DisruptorModel } from './device.ts'
import { flame, Impacts } from './effects.ts'
import { gunRange } from './gun-detail.ts'
import { hipFov, markerScale, nearPlane, worldFov } from './optics.ts'
import { presets, renderScale, type PixelCap, type Quality } from './quality.ts'
import type { Daylight } from './sun.ts'
import { filterSurfaces } from './surfaces.ts'
import { visibility } from './visibility.ts'

export class View {
  readonly catalog: ReturnType<typeof catalog>
  private renderer: WebGLRenderer
  private world = new Scene()
  private camera = new PerspectiveCamera(hipFov, 1, nearPlane(hipFov), 295)
  private weapon: Weapon
  private selectGunDetail: Art['selectGunDetail']
  private contact: ReturnType<typeof contactShadows>
  private shadows: Daylight
  private quality: Quality
  private prepared: Quality | undefined
  private maxSide: number
  private stage: Stage
  private solids: readonly Solid[]
  private scenery: Scenic
  private visibility: ReturnType<typeof visibility>
  private squads: Record<Team, Soldier[]>
  private impacts: Impacts
  private brass = new Brass()
  private device: Disruptor
  private previousEye = new Vector3()
  private previousAim = 0
  private spot = new Vector3()
  private deathCamera: DeathCamera | undefined
  private reduce = matchMedia('(prefers-reduced-motion: reduce)')
  private listeners = new AbortController()

  constructor(renderer: WebGLRenderer, art: Art, { solids }: Level, quality: Quality, pixelCap?: PixelCap) {
    const context = renderer.getContext()
    if (!('texImage3D' in context)) throw new Error('Signal Break requires WebGL 2')
    this.quality = quality
    this.renderer = renderer
    this.solids = solids
    const stage = this.stage = art.stage
    this.selectGunDetail = art.selectGunDetail
    this.maxSide = Math.min(renderer.capabilities.maxTextureSize, context.getParameter(context.MAX_RENDERBUFFER_SIZE))
    renderer.autoClear = false
    renderer.toneMapping = NeutralToneMapping
    renderer.toneMappingExposure = 1.25
    this.world.matrixWorldAutoUpdate = false
    this.shadows = stage.light(this.world)
    const { sunlight, probes, warmth } = this.shadows
    this.impacts = new Impacts(solids, sunlight, art.explosion, probes, warmth)
    this.scenery = stage.build()
    this.scenery.animate(0, this.reduce.matches)
    const disruptor = new DisruptorModel(art.device)
    this.device = new Disruptor(disruptor)
    this.world.add(this.scenery.group, this.impacts.group, this.brass.mesh, this.device.group)
    this.visibility = visibility(this.scenery.bulk ?? solids, this.scenery.group)
    const flash = flame()
    const marker = allyMarker()
    // Take neutral templates before the first-person rig attaches hands and animates the actions.
    const weapons = new Map(Object.values(firearms).map(spec => [spec.name, art.weapons[spec.name].clone()]))
    // Prewarm both lineups. The local player's slot is hidden on each restart.
    const squad = (team: Team) => Array.from({ length: teamSize },
      () => new Soldier(this.world, art.units[team], weapons, solids, flash, marker, art.knife))
    this.squads = { attacker: squad('attacker'), defender: squad('defender') }
    this.weapon = new Weapon(art.weapons, art.knife, disruptor, art.grenades, art.arms, stage.sky, sunlight, warmth)
    this.catalog = catalog(renderer, stage.sky, weapons, this.weapon.grenades.hand)
    this.world.add(this.weapon.pickups.group, this.weapon.grenades.world)
    filterSurfaces(sunlight, this.world, this.weapon.scene)
    stage.mirror(this.world, this.weapon.scene, this.camera)
    this.contact = contactShadows(context, this.world, this.camera, solids, this.shadows)

    // Drop the old context's disposal callbacks before Three recreates its
    // caches. A later resize must not delete handles from the lost context.
    renderer.domElement.addEventListener('webglcontextlost', () => {
      this.shadows.release()
      this.weapon.release()
      this.impacts.blast.release()
      this.prepared = undefined
      this.contact.release()
    }, { signal: this.listeners.signal })
    this.resize(quality, pixelCap)
  }

  // The caller frees GPU memory by recycling the whole context. Three also
  // listens to every geometry it has drawn. Shapes shared by all maps would
  // keep the old map's buffers in memory through those listeners.
  dispose() {
    this.listeners.abort()
    for (const scene of [this.world, this.weapon.scene]) {
      scene.traverse(object => {
        if (object instanceof Mesh || object instanceof Points || object instanceof Sprite) object.geometry.dispose()
      })
    }
  }

  resize(quality: Quality, pixelCap?: PixelCap) {
    if (quality !== this.quality) this.impacts.blast.release()
    this.quality = quality
    this.renderer.shadowMap.type = this.shadows.resize(quality)
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement
    if (!w || !h) return
    this.renderer.setDrawingBufferSize(w, h, renderScale(quality, w, h, devicePixelRatio, this.maxSide, pixelCap))
    this.camera.aspect = w / h
    const { motes, handShadow } = presets[quality]
    this.weapon.resizeShadow(handShadow)
    this.scenery.occluders.visible = quality === 'high'
    this.scenery.resize(this.renderer.domElement.height, motes)
    this.contact.resize(this.renderer.domElement.width, this.renderer.domElement.height, quality)
    if (this.prepared !== quality) {
      this.contact.prepare(this.renderer, this.weapon)
      this.impacts.prime()
      this.prepared = quality
    }
  }

  // Where a point of the world is in the picture, in CSS pixels, unless it is behind the camera.
  locate(point: Point) {
    const { x, y, z } = this.spot.copy(point).project(this.camera)
    const { clientWidth, clientHeight } = this.renderer.domElement
    return z < 1 ? { x: (x + 1) / 2 * clientWidth, y: (1 - y) / 2 * clientHeight } : undefined
  }

  spreadRadius(tangent: number) {
    // Project the shot cone into CSS pixels, independent of render resolution.
    return tangent * this.camera.projectionMatrix.elements[5] * this.renderer.domElement.clientHeight / 2
  }

  reset(game: Round) {
    this.deathCamera = undefined
    this.impacts.reset()
    this.brass.reset()
    this.weapon.reset()
    for (const squad of Object.values(this.squads)) for (const soldier of squad) soldier.hide()
    this.capture(game)
  }

  capture(game: Round) {
    this.previousEye.copy(game.player.eye)
    this.previousAim = game.aim
  }

  stepEffects(game: Round, shot: Shot | undefined) {
    const strikes = this.brass.step(this.solids, game.time)
    const { fragments, casingLife } = presets[this.quality]
    const reduced = this.reduce.matches
    const eject = shot ? shot.weapon !== 'AWP' : !!game.human.health && game.inventory.boltEvent === 'eject'
    if (shot || eject) {
      const { port, muzzle } = this.weapon.outlets(game, this.solids, worldFov(game.aim, game.inventory.scopeLevel), reduced)
      if (eject) this.brass.eject(game, port, casingLife)
      if (shot) this.impacts.add(shot, game.time, reduced ? 0 : fragments, port, muzzle)
    }
    for (const { origin, direction, shot } of game.gunfire) {
      const mark = shot.marks[0]
      if (!mark) continue
      const port = new Vector3().copy(origin)
      const muzzle = port.clone().addScaledVector(direction, Math.min(.7, port.distanceTo(mark.point)))
      this.impacts.add(shot, game.time, reduced ? 0 : fragments, port, muzzle)
    }
    return strikes
  }

  draw(game: Round, blend: number, preview = false) {
    const eye = game.player.eye
    const camera = this.camera
    const time = Math.max(0, game.time - tick * (1 - blend))
    const aim = game.aim && game.human.health ? MathUtils.lerp(this.previousAim, game.aim, blend) : 0
    camera.fov = worldFov(aim, game.inventory.scopeLevel)
    camera.position.copy(eye).lerp(this.previousEye, 1 - blend)
    camera.rotation.set(game.pitch, -game.yaw, 0, 'YXZ')
    const local = this.squads[game.human.team][game.human.slot]!
    const death = game.deathView
    if (death && !preview) {
      this.deathCamera ??= new DeathCamera(this.solids, game.player)
      local.fall(game.player, this.deathCamera.frame(camera, time - death.time, this.reduce.matches))
    } else local.hide()
    if (game.spectating) {
      const pose = sample(game.spectating, blend)
      camera.position.set(pose.x, pose.y + 1.61 - .57 * pose.crouch, pose.z)
      camera.rotation.set(pose.pitch, pose.yaw - Math.PI, 0, 'YXZ')
    }
    if (preview) this.stage.frame(camera)
    camera.near = nearPlane(camera.fov)
    camera.updateProjectionMatrix()
    const marker = markerScale(camera.fov)
    this.weapon.grenades.update(game, time, blend, this.reduce.matches)
    for (const bot of game.bots) {
      const model = this.squads[bot.team][bot.slot]!
      if (bot === game.spectating) {
        model.hide()
        continue
      }
      const kind = bot.inventory.grenade
      const item = bot.health && kind ? this.weapon.grenades.take(kind).model : undefined
      model.pose(bot, bot.team === game.human.team, time, blend, this.reduce.matches, game.device?.operator === bot, marker, item)
    }
    this.device.update(game, this.solids, time, blend, this.squads.attacker, this.reduce.matches, marker)
    const device = game.device?.state
    const bursts = device?.kind === 'detonated' && time - device.burst < burstLife
      ? [device, ...game.grenades] : game.grenades
    // How wide a pixel is at a distance of one metre.
    const pixel = 2 / (camera.projectionMatrix.elements[5] * this.renderer.domElement.height)
    this.impacts.update(time, bursts, this.reduce.matches, camera, pixel)
    // A near blast shakes the head. A turn about the line of sight leaves the aim where it is.
    const tremor = this.reduce.matches || preview ? 0 : this.impacts.tremor(time, camera.position)
    camera.rotation.z += .014 * tremor * Math.sin(time * 74)
    camera.position.y += .014 * tremor * Math.sin(time * 101)
    this.brass.draw(time, blend, this.reduce.matches)
    this.weapon.pickups.update(game.drops, blend, this.reduce.matches)
    const alarm = device?.kind === 'armed' ? device.deadline : device?.kind === 'detonated' ? device.burst : undefined
    this.scenery.animate(time, this.reduce.matches, alarm === undefined ? undefined : alarm - deviceTime)

    const armed = !preview && this.weapon.pose(game, camera, aim, time, this.reduce.matches, this.solids)
    camera.updateMatrixWorld()
    this.world.updateMatrixWorld()

    this.visibility.update(camera)
    const range = gunRange(camera, this.renderer.domElement.height)
    for (const squad of Object.values(this.squads)) for (const { actor } of squad) {
      if (!actor.model.visible) continue
      if (actor.gun.visible) this.selectGunDetail(actor.gun, camera, range, actor.gunMoving)
      this.visibility.actor(actor.model)
    }
    for (const drop of this.weapon.pickups.group.children) {
      if (drop.visible) this.selectGunDetail(drop, camera, range)
    }

    this.shadows.beginFrame(this.renderer)
    this.contact.draw(this.renderer, game.grenades, time, this.reduce.matches, this.impacts.veiled, armed ? this.weapon : undefined)
  }
}
