import {
  CircleGeometry, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh,
  MathUtils, Mesh, MeshBasicMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three'

import { buildCoralBay } from '../maps/coral-bay/scene.ts'
import { beside } from '../maps/course.ts'
import { coralBay, townHighway, type Course } from '../maps/index.ts'
import { buildTownHighway } from '../maps/town-highway/scene.ts'
import type { Race } from '../simulation/race.ts'
import { buildKart, exhaust, poseDriver } from './kart.ts'
import { SkidMarks } from './skids.ts'
import { skyDome } from './sky.ts'

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
type Pose = Pick<Race, 'distance' | 'offset' | 'yaw'>

function position(object: Object3D, pose: Pose, course: Course) {
  const frame = course.frameAt(pose.distance)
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
  private worlds = new Map<Course['id'], Group>()
  private active?: Course['id']
  private width = 1
  private height = 1

  private player = new Group()
  private kart = buildKart()
  private jets = exhaust()
  private ghost = this.kart.body.clone()
  private ghostPaint = new MeshBasicMaterial({ color: 0x49fffd, transparent: true })
  private sun = new DirectionalLight(0xfff2d6, 1.95)

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true })
    // Only fixed scenery casts onto the track, so the entire circuit can share
    // one shadow map. The moving kart has its own small contact shadow.
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.00045
    canvas.addEventListener('webglcontextrestored', () => { this.renderer.shadowMap.needsUpdate = true })

    this.scene.add(new HemisphereLight(0xfffbff, 0xa9b4ea, 2.35), this.sun, this.sun.target)
    this.scene.add(this.sky)

    const shadow = new Mesh(new CircleGeometry(1, 32),
      new MeshBasicMaterial({ color: 0x10132f, transparent: true, opacity: 0.59, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.set(1.46, 1.93, 1)
    shadow.position.set(0.046, 0.049, 0.09)

    this.ghost.traverse(part => {
      if (part instanceof Mesh) part.material = this.ghostPaint
      if (part instanceof InstancedMesh) part.instanceColor = null
    })

    this.player.add(this.kart.body, this.jets, shadow)
    this.scene.add(this.player, this.ghost, this.skids.mesh, this.skids.sparks)
    this.resize()
  }

  // Keep one static world per visited course. Only the active one is drawn
  // or included in the shadow map; switching back reuses its GPU resources.
  private select(course: Course) {
    if (this.active === course.id) return
    if (this.active) this.scene.remove(this.worlds.get(this.active)!)

    const town = course.id === townHighway.id
    let world = this.worlds.get(course.id)
    if (!world) {
      world = town ? buildTownHighway() : buildCoralBay()
      this.worlds.set(course.id, world)
    }
    this.active = course.id
    this.scene.add(world)

    const cx = town ? 660 : 170
    const cz = town ? 460 : 0
    const radius = town ? 790 : 272
    this.sky.scale.setScalar(town ? 1.45 : 1)
    this.camera.far = town ? 555 : 410
    this.scene.fog = town ? new Fog(0xc9f8ff, 108, 420) : new Fog(0xc9f8ff, 62, 255)
    this.sun.target.position.set(cx, 0, cz)
    this.sun.position.set(-182, 295, -155).multiplyScalar(town ? 3 : 1).add(this.sun.target.position)

    Object.assign(this.sun.shadow.camera, { left: -radius, right: radius, bottom: -radius, top: radius, far: town ? 2100 : 700 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.renderer.shadowMap.needsUpdate = true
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

  garage(seconds: number, course: Course = coralBay) {
    this.select(course)
    const aspect = this.width / this.height
    const portrait = aspect <= 1
    const sway = reduceMotion.matches ? 0 : Math.sin(seconds * 0.42) * 0.042
    const distance = course.id === townHighway.id ? 76 : 36
    const angle = -0.43 + sway - course.frameAt(distance).angle

    position(this.player, { distance, offset: 1.6, yaw: 1.06 }, course)
    this.kart.body.rotation.z = 0
    poseDriver(this.kart.head)
    this.skids.mesh.visible = this.skids.sparks.visible = false
    this.ghost.visible = this.jets.visible = false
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
    this.jets.visible = race.boost > 0
    const pulse = race.jets.kind && !race.nitro ? Math.min(1, race.boost * 6) : 1
    this.jets.scale.z = pulse * (0.94 + Math.sin(race.time * 36) * 0.13)

    const sparkColor = race.tanks ? 0xffd138 : 0x58eaff
    this.skids.update(race.time, reduceMotion.matches ? undefined : sparkColor)
  }

  drive(race: Race, ghost?: Pose) {
    const { course } = race
    this.select(course)
    position(this.player, race, course)
    this.kart.body.rotation.z = race.steer * 0.047
    poseDriver(this.kart.head, reduceMotion.matches ? undefined : race)
    this.sun.intensity = course.inTunnel(race.lapDistance) ? 0.35 : 1.95
    this.effects(race)

    const lead = ghost ? ghost.distance - race.distance : 0
    this.ghost.visible = lead > 3 && lead < 86

    if (ghost && this.ghost.visible) {
      position(this.ghost, ghost, course)
      this.ghostPaint.opacity = Math.min(0.37, (lead - 3) * 0.09)
    }

    const portrait = Math.max(0, 1 - this.width / this.height)
    const intro = reduceMotion.matches ? 0 : Math.max(0, -race.time / 3) ** 2
    // Frame the outside rear wheel as the kart swings across the line of travel.
    const lean = reduceMotion.matches ? 0 : race.driftEffect
    const town = course.id === townHighway.id
    const boost = reduceMotion.matches ? 0 : race.boostEffect
    const back = (town ? 18 + boost * 2.5 : 8.42) + portrait * 2.25 + intro * 7 + Math.abs(lean) * 1.8
    const high = (town ? 7 : 4.16) + portrait * 1.11 + intro * 1.9 + Math.abs(lean) * 0.65

    // Slide the camera along an obstruction rather than zooming into the driver.
    // With a clear view, the eye and its look-ahead point lie on the same world heading.
    const { x, y, z } = this.player.position
    const sin = Math.sin(race.cameraAngle)
    const cos = Math.cos(race.cameraAngle)
    const limit = course.barrier - 1
    // On tight hairpins the longer boom can reach past the center of curvature,
    // where a normal projection would jump to the opposite leg of the turn.
    const road = course.frameAt(race.distance)
    const lateral = race.offset - back * Math.sin(race.cameraAngle - road.angle)
    const excess = town ? lateral - MathUtils.clamp(lateral, -limit, limit) : 0
    const behind = course.locate(x - sin * back - Math.cos(road.angle) * excess,
      z + cos * back - Math.sin(road.angle) * excess, race.distance)
    const eye = beside(behind.frame, MathUtils.clamp(behind.offset, -limit, limit))
    const angle = Math.atan2(x - eye.x + sin * 3, eye.z - z + cos * 3)
    const arm = Math.hypot(x - eye.x, z - eye.z)
    const pitch = Math.atan2(y - eye.y, arm)
    const tilt = Math.atan2(high - 1, arm) - Math.atan2(high - 1, back)
    const shake = reduceMotion.matches ? 0 : race.impact * Math.sin(race.time * 65) * 0.15

    this.camera.clearViewOffset()
    this.camera.fov = (town ? 64 : 55) + portrait * 44 + boost * 6
    this.camera.position.set(eye.x, eye.y + high + shake, eye.z)
    this.camera.rotation.set(pitch - tilt - 0.175 - portrait * 0.088, -angle, -lean * 0.075, 'YXZ')

    this.draw()
  }
}
