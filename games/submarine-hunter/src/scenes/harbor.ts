import { Scene, type GameObjects } from 'phaser'

import { Ocean } from '../art/ocean.ts'
import { alignSprite, fitCanvas } from '../art/pixels.ts'
import { makeMines, makeVessels } from '../art/sprites.ts'
import { HEIGHT } from '../gameplay/rules.ts'

export class Harbor extends Scene {
  private ocean!: Ocean
  private ship!: GameObjects.Image
  private subs: GameObjects.Image[] = []
  private mines: GameObjects.Image[] = []

  constructor() {
    super('harbor')
  }

  create() {
    const aspect = window.innerWidth / window.innerHeight
    const w = Math.max(320, Math.round(HEIGHT * aspect))
    const h = Math.max(HEIGHT, Math.round(320 / aspect))

    fitCanvas(this, w, h)
    this.ocean = new Ocean(this, w, h, Math.round(h * 0.46), true)

    const subSize = Math.min(1.54, w * 0.00215)
    makeVessels(this, Math.min(1.54, w / 229), kind => kind === 'raider' ? subSize * 0.88 : subSize)
    makeMines(this, Math.min(w / 406, 1.28))

    const scale = 1 / this.cameras.main.zoom
    this.ship = this.add.image(w / 2, 0, 'ship').setOrigin(0.5, 0.96).setScale(scale)

    this.subs = [
      this.add.image(0, 0, 'patrol').setScale(scale),
      this.add.image(0, 0, 'raider').setScale(scale).setFlipX(true),
    ]

    this.mines = [0, 1].map(() => this.add.image(0, 0, 'mine').setScale(scale))
    for (const image of [this.ship, ...this.subs, ...this.mines]) alignSprite(image)
  }

  update(ms: number) {
    const t = ms / 1000
    const { width: w, height: h, surface } = this.ocean
    const narrow = w / h < 1.1

    this.ocean.draw(ms)
    this.ship.setPosition(w * 0.5 + Math.sin(t * 0.32) * 8, surface + Math.sin(t * 2.3))
    this.ocean.wake(this.ship.x, this.ship.displayWidth / 128, 1)

    this.subs.forEach((sub, i) => {
      const sign = i === 0 ? 1 : -1
      const x = w * ((i === 0 ? 0.177 : 0.823) + Math.sin(t * 0.28 + i) * 0.025)
      const y = h * (i === 0 ? (narrow ? 0.533 : 0.625) : (narrow ? 0.83 : 0.739))

      sub.setPosition(x, y + Math.sin(t * 1.1 + i * 3) * 3)
      this.ocean.trail(sub.x - sub.displayWidth * 0.49 * sign, sub.y + sub.displayWidth * 0.06, -sign * 48, -8)
    })

    this.mines.forEach((mine, i) => {
      const x = w * (i === 0 ? 0.277 : 0.75)
      const y = h * (i === 0 ? 0.807 : 0.563)
      mine.setPosition(x + Math.sin(t + i) * 2, y + Math.sin(t * 1.22 + i) * 5)
      this.ocean.trail(mine.x, mine.y + 12, -6, 26)
    })
  }
}
