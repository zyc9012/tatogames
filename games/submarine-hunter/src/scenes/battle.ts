import { Math as PMath, Scene, type GameObjects, type Physics } from 'phaser'

import { Ocean } from '../art/ocean.ts'
import { alignSprite, fitCanvas } from '../art/pixels.ts'
import { makeCharge, makeMines, makeVessels, shotColors } from '../art/sprites.ts'
import { Conditions } from '../gameplay/conditions.ts'
import {
  boats, chainMines, CHARGE_RADIUS, type Hazard, HEIGHT, hullStrength, inBlast, type Kind, type Launch, MAGAZINE,
  MINE_RADIUS, mineSlots, missions, pace, type Point, salvo, Score, seaIndex, seas, seekerCourse,
  type Shot, SURFACE, WIDTH,
} from '../gameplay/rules.ts'
import { play } from '../sound.ts'

type Sprite = Physics.Arcade.Image
type Mine = Sprite & { shot: Shot; releaseAt: number; targetX: number }

const SPLIT_TIME = 0.95
const SHARD_SPEED = 102
const SHIP_SCALE = 0.76
const MINE_SCALE = 0.82
const fieldHeight = () => PMath.Clamp(Math.round(WIDTH * window.innerHeight / window.innerWidth), 352, 1320)

interface Enemy {
  image: Sprite
  bar: GameObjects.Graphics | undefined
  decoy: GameObjects.Image | null
  lane: number
  kind: Kind
  hp: number
  speed: number
  fireAt: number
  warned: boolean
  round: number
  dashUntil: number
}

export class Battle extends Scene {
  level = 0
  score = new Score()
  direction = 0
  dropRequested = false
  ending = false
  loss: Shot | Hazard = 'mine'

  private ocean!: Ocean
  private conditions!: Conditions
  private marks!: GameObjects.Graphics
  private ship!: Sprite

  private fleet: Enemy[] = []
  private charges: Sprite[] = []
  private mines: Mine[] = []

  private pendingSlots = 0
  private deployed = 0
  private elapsed = 0

  private depthScale = 1
  private unit = 1

  private updateHud: () => void
  private showResult: (won: boolean) => void

  constructor(updateHud: () => void, showResult: (won: boolean) => void) {
    super('battle')
    this.updateHud = updateHud
    this.showResult = showResult
  }

  get ammo() {
    return MAGAZINE - this.charges.length
  }

  get mission() {
    return missions[this.level]!
  }

  get sea() {
    return seas[seaIndex(this.level)]!
  }

  create({ level }: { level: number }) {
    // Phaser reuses this scene for retries and new missions, including its instance fields.
    this.level = level
    this.ending = false
    this.loss = 'mine'
    this.pendingSlots = 0
    this.score = new Score()
    this.fleet = []
    this.charges = []
    this.mines = []
    this.deployed = this.elapsed = 0

    this.setField(fieldHeight())
    this.ship = this.physics.add.image(WIDTH / 2, this.ocean.surface + 1, 'ship')
      .setCollideWorldBounds(true).setDragX(1450).setMaxVelocity(222, 0)
    this.sizeSprite(this.ship, 'ship')
    alignSprite(this.ship)

    this.conditions = new Conditions(this.mission, this.ship)
    this.marks = this.add.graphics().setDepth(2)
    this.mission.lanes.forEach((_, lane) => this.spawn(lane))
    this.updateHud()
  }

  private setField(height: number) {
    fitCanvas(this, WIDTH, height)
    this.physics.world.setBounds(0, 0, WIDTH, height)

    // Lane positions and vertical speeds scale with depth. Hulls and blast radii use a capped scale.
    this.depthScale = height / HEIGHT
    this.unit = PMath.Clamp(height / 720, 1, 1.45)
    this.ocean = new Ocean(this, WIDTH, height, Math.round(SURFACE * this.depthScale), false, this.sea)

    makeVessels(this, SHIP_SCALE * this.unit, kind => boats[kind].scale * this.unit, this.sea)
    makeCharge(this, this.unit)
    makeMines(this, MINE_SCALE * this.unit)
  }

  private sizeSprite(image: Sprite, kind: 'ship' | 'charge' | 'mine' | Kind) {
    // Art is already at display resolution. Keep the hitboxes in the original world units.
    const zoom = this.cameras.main.zoom
    const size = zoom * this.unit

    image.setSizeToFrame().setScale(1 / zoom)

    if (kind === 'charge') {
      image.setOrigin(0.5).setBodySize(10 * size, 18 * size)
    } else if (kind === 'mine') {
      const radius = 9 * MINE_SCALE * size
      const offset = image.width / 2 - radius
      image.setOrigin(0.5).setCircle(radius, offset, offset)
    } else if (kind === 'ship') {
      const scale = size * SHIP_SCALE
      image.setOrigin(0.5, 0.96).setBodySize(112 * scale, 12 * scale)
        .setOffset(image.displayOriginX - 56 * scale, image.displayOriginY + (35 - 48 * 0.96) * scale)
    } else {
      // The hull is centered at y = 25 in the 38-pixel design, below the periscope.
      const scale = size * boats[kind].scale
      image.setOrigin(0.5, 25 / 38).setBodySize(90 * scale, 20 * scale)
        .setOffset(image.displayOriginX - 45 * scale, image.displayOriginY - 10 * scale)
    }

    // Charges can collide in the same frame they spawn, after Arcade's normal pre-update.
    if (image.body && 'preUpdate' in image.body) image.body.preUpdate(false, 0)
  }

  resize() {
    const height = fieldHeight()
    if (this.ending) return

    // Scale depth and vertical velocity together so time to impact survives rotation.
    const ratio = height / this.ocean.height
    this.ocean.destroy()
    this.setField(height)
    this.ship.setY(this.ocean.surface + 1)
    this.sizeSprite(this.ship, 'ship')

    for (const enemy of this.fleet) {
      const { image, kind, decoy } = enemy
      this.sizeSprite(image, kind)
      this.health(enemy)
      decoy?.setSizeToFrame().updateDisplayOrigin().setScale(image.scale)
    }

    for (const charge of this.charges) this.sizeSprite(charge, 'charge')

    for (const mine of this.mines) {
      if (mine.shot === 'mine') this.sizeSprite(mine, 'mine')
      else mine.setScale(MINE_SCALE * this.unit)
    }

    for (const image of [...this.fleet.map(e => e.image), ...this.charges, ...this.mines]) {
      image.setY(image.y * ratio)
      image.setVelocityY(image.body!.velocity.y * ratio)
    }
  }

  private reload() {
    const [min, max] = this.mission.interval
    return PMath.Between(min * 1000, max * 1000)
  }

  private spawn(lane: number) {
    const index = this.deployed
    const kind = this.mission.fleet[index]
    if (this.ending || !kind) return

    this.deployed++

    const spec = boats[kind]

    const tactic = this.mission.tactic
    const dir = index % 2 === 0 ? 1 : -1
    const first = this.level === 0 && index === 0
    const distance = tactic === 'pincer' ? 235 : PMath.Between(135, 300)
    const x = first ? 318 : WIDTH / 2 - dir * distance
    const y = (this.mission.lanes[lane]! + (this.level === 0 ? 37 * index : 0)) * this.depthScale

    const speed = spec.speed + (index % 3) * 5 + pace(this.level) * 2

    let delay = first ? this.reload() : PMath.Between(1800, this.reload())
    if (tactic === 'pincer') delay = 2400 + Math.floor(lane / 2) * 900
    if (tactic === 'ambush') delay = PMath.Between(1250, 2200)

    const image = this.physics.add.image(x, y, kind)
      .setVelocityX(dir * speed).setBounceX(1).setCollideWorldBounds(true).setFlipX(dir < 0)
    this.sizeSprite(image, kind)

    const hp = hullStrength(this.mission, kind)
    const bar = hp > 1 ? this.add.graphics().setDepth(2) : undefined
    alignSprite(image, bar)

    // Decoys have no physics body, so charges pass through them.
    const decoy = this.mission.sonar === 'decoy' && kind !== 'boss'
      ? this.add.image(WIDTH - x, y, kind).setOrigin(0.5, 25 / 38).setAlpha(0.42).setVisible(false)
      : null

    if (decoy) alignSprite(decoy)

    const enemy = {
      image, bar, decoy, lane, kind, speed, hp,
      fireAt: this.elapsed + delay,
      warned: false, round: 0, dashUntil: 0,
    }

    this.health(enemy)
    this.fleet.push(enemy)
  }

  private patrol(enemy: Enemy) {
    const { image, kind, hp, lane } = enemy
    const { tactic, sonar } = this.mission
    const dir = Math.sign(image.body!.velocity.x)
    const furious = kind === 'boss' && hp <= 2
    let speed = enemy.speed * (this.elapsed < enemy.dashUntil ? 2.2 : furious ? 1.65 : 1)
    if (tactic === 'surge') speed *= 1 + Math.sin(this.elapsed / 620 + lane * 2) * 0.45

    if (tactic === 'dive') {
      const depth = this.mission.lanes[lane]! + 13 * Math.sin(this.elapsed / 900 + lane * 2)
      image.setVelocityY((depth * this.depthScale - image.y) * 6)
    }

    image.setVelocityX(dir * speed).setFlipX(dir < 0)

    const hidden = sonar && kind !== 'boss' && !this.conditions.scanning

    if (sonar && kind !== 'boss') {
      image.setAlpha(hidden ? (sonar === 'cloak' ? 0.05 : 0.42) : 1)
      enemy.bar?.setVisible(!hidden)
      enemy.decoy?.setVisible(Boolean(hidden)).setScale(image.scale).setFlipX(!image.flipX)
        .setPosition(WIDTH - image.x, image.y)
    }

    this.ocean.trail(image.x - dir * image.displayWidth * 0.49, image.y, -30 * dir, -6)

    if (this.level < 3 && enemy.fireAt - this.elapsed <= 800) {
      if (!enemy.warned) {
        enemy.warned = true
        play('ping')
      }

      this.launchWarning(image.x, image.y - image.displayHeight * 0.72)
      this.ocean.trail(image.x, image.y - 5, 0, -36)
    }

    if (this.elapsed < enemy.fireAt) return

    const shots = salvo(this.mission, kind, hp, enemy.round)

    if (mineSlots(this.mines) + this.pendingSlots + mineSlots(shots) <= this.mission.mineLimit) {
      for (const launch of shots) this.fire(enemy, dir, launch)
      enemy.round++
    }

    if (kind === 'raider') enemy.dashUntil = this.elapsed + 1200
    if (tactic === 'reverse') image.setVelocityX(-dir * speed)
    enemy.fireAt = this.elapsed + this.reload() * (furious ? 0.63 : 1)
    enemy.warned = false
  }

  private fire({ image, kind }: Enemy, dir: number, launch: Launch) {
    const { shot, offset, vx = 0, delay } = launch

    const shoot = () => {
      if (!this.ending && image.active) {
        this.launch(shot, image.x + dir * offset * this.unit, image.y - 14 * boats[kind].scale * this.unit, dir * vx)
        play('launch')
      }
    }

    if (!delay) return shoot()

    // Reserve capacity now so other boats cannot crowd out the rest of this salvo.
    const reserved = mineSlots([launch])
    this.pendingSlots += reserved

    this.time.delayedCall(delay, () => {
      this.pendingSlots -= reserved
      shoot()
    })
  }

  private launch(shot: Shot, x: number, y: number, vx: number) {
    const vy = (-62 - 5 * pace(this.level)) * this.depthScale
    const image = this.physics.add.image(x, y, shot).setVelocity(vx, vy)

    if (shot === 'mine') {
      this.sizeSprite(image, 'mine')
      alignSprite(image)
    } else {
      image.setScale(MINE_SCALE * this.unit).setCircle(9, 3, 3).setDepth(1)
    }

    this.mines.push(Object.assign(image, { shot, releaseAt: 0, targetX: x }))
  }

  private health({ image, bar, kind, hp }: Enemy) {
    if (!bar) return

    const total = hullStrength(this.mission, kind)

    const zoom = this.cameras.main.zoom
    const gap = Math.max(1, Math.round(zoom))
    const pad = Math.max(1, Math.round(2 * zoom))
    const step = Math.round(8 * zoom)
    const height = Math.round(3 * zoom)

    const width = total * step - gap + 2 * pad
    const x = Math.round((image.width - width) / 2)
    const y = Math.round(image.displayOriginY + image.height * 0.39)

    bar.clear().setScale(1 / zoom)
    bar.fillStyle(0x04112c).fillRect(x, y, width, height + 2 * pad)
    bar.fillStyle(hp <= total / 2 ? 0xff5b40 : 0xffca3d)
    for (let i = 0; i < hp; i++) bar.fillRect(x + pad + i * step, y + pad, step - gap, height)
  }

  private launchWarning(x: number, y: number) {
    const bright = Math.floor(this.elapsed / 140) % 2
    this.marks.fillStyle(0x401332).fillCircle(x, y - 5, 8)
    this.marks.fillStyle(shotColors.mine, bright ? 1 : 0.55).fillCircle(x, y - 5, 7)
    this.marks.fillStyle(0xffffc6).fillRect(x - 1, y - 10, 3, 6).fillRect(x - 1, y - 3, 3, 2)
  }

  private trajectory(from: Point, x: number, y: number, color: number) {
    const r = Math.round(10 * this.unit)
    const distance = Math.hypot(x - from.x, y - from.y)
    const trail = this.ocean.g

    for (let d = r * 1.5; d < distance - r; d += r) {
      const px = Math.round(x + (from.x - x) * d / distance)
      const py = Math.round(y + (from.y - y) * d / distance)
      trail.fillStyle(0x240f42, 0.7).fillRect(px - 2, py - 2, 4, 4)
      trail.fillStyle(color).fillRect(px - 1, py - 1, 2, 2)
    }
  }

  private seekerSight(mine: Sprite, x: number, locked: boolean) {
    const y = this.ocean.surface
    const color = locked ? 0xffcf38 : 0xff8cff
    const r = Math.round(10 * this.unit)
    this.trajectory(mine, x, y, color)

    const g = this.marks

    for (const width of [4, 2]) {
      g.lineStyle(width, width === 4 ? 0x240f42 : color)

      if (locked) {
        g.beginPath().moveTo(x, y - r).lineTo(x + r, y).lineTo(x, y + r)
          .lineTo(x - r, y).closePath().strokePath()
      } else {
        g.strokeCircle(x, y, r)
      }

      g.lineBetween(x - 4, y, x + 4, y).lineBetween(x, y - 4, x, y + 4)
    }
  }

  private split(mine: Mine, secondsLeft: number) {
    // A time-based split gives the shards the same horizontal reach on tall and wide screens.
    const y = this.ocean.surface + SPLIT_TIME * -mine.body!.velocity.y

    if (secondsLeft <= SPLIT_TIME) {
      const { x, y: splitY } = mine
      mine.destroy()
      for (const side of [-1, 1]) this.launch('shard', x + side * 7, splitY, side * SHARD_SPEED)
    } else {
      this.trajectory(mine, mine.x, y, shotColors.split)

      for (const side of [-1, 1]) {
        this.trajectory({ x: mine.x, y }, mine.x + side * (7 + SHARD_SPEED * SPLIT_TIME), this.ocean.surface, shotColors.split)
      }
    }
  }

  private hover(mine: Mine, depth: number) {
    if (!mine.releaseAt) {
      // Lock the target before the countdown so the player can dodge the dash.
      mine.releaseAt = this.elapsed + 900
      mine.targetX = PMath.Clamp(this.ship.x, mine.x - 165, mine.x + 165)
      mine.setVelocity(0, 0)
    }

    const dx = mine.targetX - mine.x

    if (this.elapsed < mine.releaseAt) {
      const radius = 12 + (mine.releaseAt - this.elapsed) / 50
      this.marks.lineStyle(2, shotColors.hover).strokeCircle(mine.x, mine.y, radius)
    } else if (mine.body!.velocity.y === 0) {
      mine.setVelocity(dx / 0.65, -depth / 0.65)
    }

    mine.setRotation(Math.atan2(dx, depth))
    this.seekerSight(mine, mine.targetX, true)
  }

  private guideMine(mine: Mine) {
    const depth = mine.y - this.ocean.surface
    const velocity = mine.body!.velocity

    if (mine.shot === 'seeker') {
      const course = seekerCourse(mine.x, velocity.x, this.ship.x, depth / -velocity.y)
      mine.setVelocityX(course.vx).setRotation(Math.atan2(course.vx, -velocity.y))
      this.seekerSight(mine, course.impactX, course.locked)
    } else if (mine.shot === 'split') {
      this.split(mine, depth / -velocity.y)
      if (!mine.active) return
    } else if (mine.shot === 'hover' && (mine.releaseAt || depth <= 82 * this.depthScale)) {
      this.hover(mine, depth)
    } else if (mine.shot === 'fan' || mine.shot === 'cross' || mine.shot === 'shard') {
      const impactX = mine.x + velocity.x * depth / -velocity.y
      mine.setRotation(Math.atan2(velocity.x, -velocity.y))
      this.trajectory(mine, impactX, this.ocean.surface, shotColors[mine.shot])
    }

    const dx = -Math.sin(mine.rotation)
    const dy = Math.cos(mine.rotation)

    this.ocean.trail(mine.x + dx * 10, mine.y + dy * 10, dx * 24, dy * 24)
  }

  private guide() {
    const target = this.fleet[0]
    if (!target) return

    const x = Math.round(this.ship.x)
    const y = target.image.y

    this.marks.fillStyle(0xfff5be, 0.7)
    for (let dot = this.ocean.surface + 8; dot < y - 9; dot += 8) this.marks.fillRect(x, dot, 1, 4)
    this.marks.lineStyle(1, 0xffe399, 0.9).strokeCircle(x, y, 7)
    this.marks.fillRect(x - 10, y, 21, 1).fillRect(x, y - 10, 1, 21)
  }

  private chargesStep() {
    if (this.dropRequested && this.ammo) {
      const charge = this.physics.add.image(this.ship.x, this.ocean.surface + 8 * this.unit, 'charge')
        .setDepth(2).setVelocityY(142 * this.depthScale)
      this.sizeSprite(charge, 'charge')
      alignSprite(charge)
      this.charges.push(charge)
      this.score.shots++
      play('drop')
      this.updateHud()
    }

    // Discard presses made at capacity instead of firing as soon as a slot opens.
    this.dropRequested = false

    for (const charge of this.charges) {
      if (this.mission.current) charge.setVelocityX(this.conditions.current)
      this.ocean.trail(charge.x, charge.y - 8, 0, -28)

      const hit = this.mines.some(m => this.physics.overlap(charge, m))
        || this.fleet.some(e => this.physics.overlap(charge, e.image))
      if (hit) this.detonate(charge)

      if (hit || charge.y > this.ocean.height - 6 || charge.x < -7 || charge.x > WIDTH + 7) {
        charge.destroy()
        this.charges = this.charges.filter(c => c !== charge)
        this.updateHud()
      }

      if (this.score.sunk === this.mission.fleet.length) {
        this.finish(true)
        return
      }
    }
  }

  private detonate(charge: Sprite) {
    const chain = chainMines(charge, this.mines, this.unit)
    const kills = []

    for (const enemy of this.fleet) {
      const hull = enemy.image.body!
      const byMine = chain.some(mine => inBlast(mine, MINE_RADIUS * this.unit, hull))
      if (!byMine && !inBlast(charge, CHARGE_RADIUS * this.unit, hull)) continue

      // Armor absorbs one hit per charge, including its entire chain reaction.
      if (--enemy.hp === 0) {
        kills.push({ kind: enemy.kind, byMine })
        this.explode(enemy.image, enemy.kind === 'boss' ? 100 : 38)
        enemy.decoy?.destroy()
        enemy.image.destroy()
        this.time.delayedCall(this.mission.tactic === 'ambush' ? 350 : 900, () => this.spawn(enemy.lane))
      } else {
        this.health(enemy)
        this.tweens.add({ targets: enemy.image, alpha: 0.35, yoyo: true, duration: 90, repeat: 1 })
      }
    }

    this.fleet = this.fleet.filter(e => e.hp > 0)

    for (const mine of chain) {
      this.explode(mine, MINE_RADIUS * this.unit)
      mine.destroy()
    }

    this.mines = this.mines.filter(m => m.active)
    this.explode(charge, CHARGE_RADIUS * this.unit)
    play('boom')
    this.shake(130, chain.length ? 0.006 : 0.003)

    const before = this.score.points
    this.score.hit(this.elapsed, chain.length, kills)

    const bonus = this.score.points - before

    if (bonus > 0) {
      const text = this.add.text(charge.x, charge.y - 20, `+${bonus}`, {
        fontFamily: 'monospace', fontSize: '15px', fontStyle: 'bold', color: '#ffec82',
        stroke: '#061333', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(5)

      this.tweens.add({ targets: text, y: text.y - 36, alpha: 0, duration: 1020, onComplete: () => text.destroy() })
    }
  }

  private explode({ x, y }: Point, radius: number) {
    const ring = this.add.circle(x, y, radius).setStrokeStyle(2, 0x9ffaff).setScale(0.15).setDepth(3)
    this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 460, onComplete: () => ring.destroy() })

    const colors = [0xff4529, 0xff942e, 0xffdf54, 0xfff5d0]

    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * 2 * Math.PI
      const distance = radius * (0.3 + Math.random() * 0.7)
      const size = PMath.Between(6, 16)
      const spark = this.add.rectangle(x, y, size, size, colors[i % 4]).setDepth(4)

      this.tweens.add({
        targets: spark, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance - 8,
        duration: PMath.Between(300, 700), scale: 0, angle: 90, ease: 'Quad.easeOut',
        onComplete: () => spark.destroy(),
      })
    }
  }

  private shake(duration: number, intensity: number) {
    // Phaser scales the shake by zoom both in the effect and in the camera transform.
    const camera = this.cameras.main
    camera.shake(duration, intensity / camera.zoom ** 2)
  }

  private finish(won: boolean) {
    this.ending = true

    // Pause physics only: the explosion and the timer that opens the results still need to run.
    this.physics.pause()
    this.marks.clear()
    for (const enemy of this.fleet) enemy.bar?.setVisible(false)

    if (!won) {
      this.explode(this.ship, 74)
      this.ship.setVisible(false)
      this.shake(360, 0.012)
      play('boom')
    }

    this.time.delayedCall(900, () => {
      play(won ? 'clear' : 'fail')
      this.showResult(won)
    })
  }

  update(_time: number, delta: number) {
    if (this.ending) return

    // Count only active play time so pausing preserves cooldowns, hazards and combo windows.
    this.elapsed += delta

    const combo = this.score.combo
    this.score.tick(this.elapsed)
    if (this.score.combo !== combo) this.updateHud()

    this.ocean.draw(this.elapsed)
    this.marks.clear()

    const hazard = this.conditions.update(this.elapsed, this.ocean)

    if (hazard) {
      this.loss = hazard
      this.finish(false)
      return
    }

    this.ship.setAccelerationX(this.direction * 1260)
    if (this.direction) this.ship.setFlipX(this.direction < 0)

    this.ocean.wake(this.ship.x, SHIP_SCALE * this.unit, this.ship.flipX ? -1 : 1)
    if (this.level === 0) this.guide()
    for (const enemy of this.fleet) this.patrol(enemy)

    for (const mine of this.mines) {
      if (this.physics.overlap(mine, this.ship)) {
        this.loss = mine.shot
        mine.destroy()
        this.finish(false)
        return
      }

      if (mine.y <= this.ocean.surface || mine.x < -12 || mine.x > WIDTH + 12) {
        mine.destroy()
      } else {
        this.guideMine(mine)
      }
    }

    this.mines = this.mines.filter(m => m.active)

    this.chargesStep()
  }
}
