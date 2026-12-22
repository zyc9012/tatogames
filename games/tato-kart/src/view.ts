import {
  BoxGeometry, CircleGeometry, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh,
  MathUtils, Mesh, MeshBasicMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three'

import { buildCoast, skyDome } from './coast.ts'
import { asphalt, barrier, beside, frameAt, locate } from './course.ts'
import { buildKart, exhaust } from './kart.ts'
import type { Race } from './race.ts'
import { buildRoad, inTunnel } from './road.ts'
import { SkidMarks } from './skids.ts'

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
type Pose = Pick<Race, 'distance' | 'offset' | 'yaw'>

function position(object: Object3D, pose: Pose) {
  const frame = frameAt(pose.distance)
  object.position.copy(beside(frame, pose.offset))
  object.rotation.set(frame.pitch, -frame.angle, 0, 'YXZ')
  // Tilting the road shortens its horizontal projection, not the kart's world yaw.
  object.rotateY(-Math.atan2(Math.sin(pose.yaw) * Math.cos(frame.pitch), Math.cos(pose.yaw)))
}

export class View {
  readonly skids = new SkidMarks()
  private scene = new Scene()
  private sky = skyDome()
  private camera = new PerspectiveCamera(55, 1, 0.12, 410)
  private renderer: WebGLRenderer
  private width = 1
  private height = 1

  private player = new Group()
  private kart = buildKart()
  private jets = exhaust()
  private ghost = this.kart.body.clone()
  private ghostPaint = new MeshBasicMaterial({ color: 0x49fffd, transparent: true })
  private sun = new DirectionalLight(0xfff2d6, 1.95)
  private sparks = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 24)
  private particle = new Object3D()

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true })
    this.scene.fog = new Fog(0xc9f8ff, 62, 255)
    this.sun.target.position.set(170, 0, 0)
    this.sun.position.set(-12, 295, -155)

    // Only fixed scenery casts onto the track, so the entire circuit can share
    // one shadow map. The moving kart has its own small contact shadow.
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.00045
    Object.assign(this.sun.shadow.camera, { left: -272, right: 272, bottom: -272, top: 272, far: 700 })
    this.sun.shadow.camera.updateProjectionMatrix()
    canvas.addEventListener('webglcontextrestored', () => { this.renderer.shadowMap.needsUpdate = true })

    this.scene.add(new HemisphereLight(0xfffbff, 0xa9b4ea, 2.35), this.sun, this.sun.target)
    this.scene.add(this.sky, buildCoast(), buildRoad())

    const shadow = new Mesh(new CircleGeometry(1, 32),
      new MeshBasicMaterial({ color: 0x10132f, transparent: true, opacity: 0.59, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.set(1.46, 1.93, 1)
    shadow.position.set(0.046, 0.049, 0.09)

    this.ghost.traverse(part => {
      if (part instanceof InstancedMesh) {
        part.material = this.ghostPaint
        part.instanceColor = null
      }
    })

    this.sparks.frustumCulled = false
    this.player.add(this.kart.body, this.jets, shadow, this.sparks)
    this.scene.add(this.player, this.ghost, this.skids.mesh)
    this.resize()
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.renderer.domElement
    if (!width || !height) return

    this.width = width
    this.height = height
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8, Math.sqrt(2_400_000 / (width * height))))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
  }

  private draw() {
    this.sky.position.copy(this.camera.position)
    this.camera.updateProjectionMatrix()
    this.renderer.render(this.scene, this.camera)
  }

  garage(seconds: number) {
    const aspect = this.width / this.height
    const portrait = aspect <= 1
    const sway = reduceMotion.matches ? 0 : Math.sin(seconds * 0.42) * 0.042
    const angle = -0.43 + sway

    position(this.player, { distance: 36, offset: 1.6, yaw: 1.06 })
    this.kart.body.rotation.z = 0
    this.kart.head.rotation.set(0, 0, 0)
    this.skids.mesh.visible = false
    this.ghost.visible = this.jets.visible = this.sparks.visible = false
    this.sun.intensity = 1.95

    const { x, y, z } = this.player.position
    const halfView = portrait ? Math.max(0.76, 0.429 / aspect) : Math.max(0.39, 0.623 / aspect)
    this.camera.fov = 2 * MathUtils.radToDeg(Math.atan(halfView))
    this.camera.position.set(x - Math.sin(angle) * 6.35, y + 2.14, z - Math.cos(angle) * 6.35)
    this.camera.lookAt(x, y + 1.18, z)
    this.camera.setViewOffset(this.width, this.height, portrait ? 0 : -this.width * 0.212,
      this.height * (portrait ? 0.018 : -0.021), this.width, this.height)

    this.draw()
  }

  private effects(race: Race) {
    const rough = Math.abs(race.offset) > asphalt
    const skid = Math.abs(race.slide) > 0.31
    this.jets.visible = race.boost > 0
    const pulse = race.jets.kind && !race.nitro ? Math.min(1, (race.jets.until - race.time) * 6) : 1
    this.jets.scale.z = pulse * (0.94 + Math.sin(race.time * 36) * 0.13)
    this.sparks.visible = !reduceMotion.matches && race.speed > 7 && (rough || skid)
    if (!this.sparks.visible) return

    this.sparks.material.color.setHex(rough ? 0xffca78 : race.tanks ? 0xffe229 : 0x64ffff)

    for (let i = 0; i < this.sparks.count; i++) {
      const t = (i * 0.618 + race.time * (3 + i % 3)) % 1
      const side = i % 2 ? 1 : -1
      const size = (1 - t) * (rough ? 0.23 : 0.084)

      this.particle.scale.set(size, size, size * (rough ? 1 : 4))
      this.particle.position.set(side * (1 + t * (0.2 + i % 5 * 0.16)) + race.slide * t,
        0.12 + Math.sin(t * Math.PI) * (0.18 + i % 5 * 0.14), 1.26 + t * 2.5)
      this.particle.rotation.set(-0.12, -side * 0.27, t * 3)
      this.particle.updateMatrix()
      this.sparks.setMatrixAt(i, this.particle.matrix)
    }
  }

  drive(race: Race, ghost?: Pose) {
    position(this.player, race)
    this.kart.body.rotation.z = race.steer * 0.047
    // The driver faces -Z: positive pitch leans back, negative roll leans right.
    const pitchBack = reduceMotion.matches ? 0 : race.accelerationEffect * 0.39
    const bank = reduceMotion.matches ? 0 : -race.turnEffect * 0.54
    this.kart.head.rotation.set(pitchBack, 0, bank)
    this.skids.update(race.time)
    this.sun.intensity = inTunnel(race.lapDistance) ? 0.35 : 1.95
    this.effects(race)

    const lead = ghost ? ghost.distance - race.distance : 0
    this.ghost.visible = lead > 3 && lead < 86

    if (ghost && this.ghost.visible) {
      position(this.ghost, ghost)
      this.ghostPaint.opacity = Math.min(0.37, (lead - 3) * 0.09)
    }

    const portrait = Math.max(0, 1 - this.width / this.height)
    const intro = reduceMotion.matches ? 0 : Math.max(0, -race.time / 3) ** 2
    // Frame the outside rear wheel as the kart swings across the line of travel.
    const lean = reduceMotion.matches ? 0 : race.driftEffect
    const back = 8.42 + portrait * 2.25 + intro * 7 + Math.abs(lean) * 1.8
    const high = 4.16 + portrait * 1.11 + intro * 1.9 + Math.abs(lean) * 0.65

    // Slide the camera along an obstruction rather than zooming into the driver.
    // With a clear view, the eye and its look-ahead point lie on the same world heading.
    const { x, y, z } = this.player.position
    const sin = Math.sin(race.cameraAngle)
    const cos = Math.cos(race.cameraAngle)
    const behind = locate(x - sin * back, z + cos * back, race.distance)
    const limit = barrier - 1
    const eye = beside(behind.frame, MathUtils.clamp(behind.offset, -limit, limit))
    const angle = Math.atan2(x - eye.x + sin * 3, eye.z - z + cos * 3)
    const arm = Math.hypot(x - eye.x, z - eye.z)
    const pitch = Math.atan2(y - eye.y, arm)
    const tilt = Math.atan2(high - 1, arm) - Math.atan2(high - 1, back)
    const shake = reduceMotion.matches ? 0 : race.impact * Math.sin(race.time * 65) * 0.15
    const boost = reduceMotion.matches ? 0 : race.boostEffect

    this.camera.clearViewOffset()
    this.camera.fov = 55 + portrait * 44 + boost * 6
    this.camera.position.set(eye.x, eye.y + high + shake, eye.z)
    this.camera.rotation.set(pitch - tilt - 0.175 - portrait * 0.088, -angle, -lean * 0.075, 'YXZ')

    this.draw()
  }
}
