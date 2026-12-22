import {
  AmbientLight, DirectionalLight, MathUtils, Mesh, MeshPhongMaterial, PerspectiveCamera,
  Scene, Vector3, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

import { faces, type Cube, type Face, type Move } from '../cube.ts'

export const palette = {
  U: '#edf1ff', D: '#ffda23', L: '#ff791c', R: '#ff354d', F: '#0cda91', B: '#287aff',
} satisfies Record<Face, string>

const shell = new RoundedBoxGeometry(0.99, 0.99, 0.99, 3, 0.085)
const plastic = new MeshPhongMaterial({ color: 0x101329, specular: 0x65718a, shininess: 52 })
const tile = new RoundedBoxGeometry(0.91, 0.91, 0.2, 3, 0.1)

const paints = new Map(faces.map(face => [
  face, new MeshPhongMaterial({ color: palette[face], specular: 0x60627a, shininess: 42 }),
]))

const front = new Vector3(0, 0, 1)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const homeYaw = 0.59
const homePitch = 0.45
const distance = 5.2

export class CubeView {
  private renderer: WebGLRenderer
  private scene = new Scene()

  readonly camera = new PerspectiveCamera(30, 1, 0.1, 60)

  private canvas: HTMLCanvasElement
  private cube: Cube

  private blocks: Mesh[] = []

  private yaw = homeYaw
  private pitch = homePitch
  private frame = 0

  side = 1

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, cube: Cube) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true })
    this.cube = cube
    this.scene.add(new AmbientLight(0xffffff, 1.65))

    const key = new DirectionalLight(0xfff9f4, 1.68)
    const fill = new DirectionalLight(0xe4ecff, 1.45)
    const rim = new DirectionalLight(0xd3ddff, 0.9)

    key.position.set(-3, 7, 6)
    fill.position.set(6, 2, -3)
    rim.position.set(0, -5, -6)
    this.scene.add(key, fill, rim)

    this.load(cube)
    new ResizeObserver(() => this.resize()).observe(canvas)
    canvas.addEventListener('webglcontextrestored', () => this.draw())
  }

  get size() {
    return this.cube.size
  }

  load(cube: Cube) {
    cancelAnimationFrame(this.frame)
    this.cube = cube
    this.scene.remove(...this.blocks)

    this.blocks = cube.pieces.map(piece => {
      const block = new Mesh(shell, plastic)

      for (const { color } of piece.stickers) {
        block.add(new Mesh(tile, paints.get(color)))
      }

      return block
    })

    this.scene.add(...this.blocks)
    this.alignStickers()
    this.resize()
    this.pose()
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas
    if (!width || !height) return

    this.side = Math.min(width / 1.85, height / 2.07)
    this.canvas.parentElement!.style.setProperty('--side', `${this.side}px`)

    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(width, height, false)

    this.camera.aspect = width / height
    this.camera.fov = 2 * MathUtils.radToDeg(Math.atan(height / (2 * distance * this.side)))
    this.camera.updateProjectionMatrix()
    this.orbit(0, 0)
  }

  orbit(dx: number, dy: number) {
    this.yaw -= dx
    this.pitch = MathUtils.clamp(this.pitch + dy, -1.56, 1.56)

    this.camera.position.setFromSphericalCoords(this.cube.size * distance, Math.PI / 2 - this.pitch, this.yaw)
    this.camera.lookAt(0, 0, 0)
    this.draw()
  }

  home() {
    this.yaw = homeYaw
    this.pitch = homePitch
    this.orbit(0, 0)
  }

  private draw() {
    this.renderer.render(this.scene, this.camera)
  }

  private alignStickers() {
    this.cube.pieces.forEach((piece, i) => {
      piece.stickers.forEach(({ normal }, j) => {
        const sticker = this.blocks[i]!.children[j]!
        sticker.position.copy(normal)
        sticker.quaternion.setFromUnitVectors(front, sticker.position)
        sticker.position.multiplyScalar(0.425)
      })
    })
  }

  pose(slice?: Pick<Move, 'axis' | 'layer'>, angle = 0) {
    const center = (this.cube.size - 1) / 2

    this.cube.pieces.forEach(({ position }, i) => {
      const block = this.blocks[i]!
      block.position.copy(position).subScalar(center)
      block.rotation.set(0, 0, 0)

      if (slice && position[slice.axis] === slice.layer) {
        block.rotation[slice.axis] = angle
        block.position.applyQuaternion(block.quaternion)
      }
    })

    this.draw()
  }

  finish() {
    cancelAnimationFrame(this.frame)
    this.pose()
  }

  animate(move: Move, dragged = 0) {
    cancelAnimationFrame(this.frame)
    this.alignStickers()

    // The model has already committed. Animate the remaining angle back to zero
    // so a fast follow-up move can interrupt the animation without losing a turn.
    const from = dragged - move.direction * Math.PI / 2
    if (reducedMotion.matches || !from) return this.pose()

    const start = performance.now()
    const duration = Math.max(70, Math.abs(from) * 105)

    const step = (now: number) => {
      const t = MathUtils.clamp((now - start) / duration, 0, 1)
      this.pose(move, from * (1 - t) ** 3)
      if (t < 1) this.frame = requestAnimationFrame(step)
    }

    step(start)
  }

}
