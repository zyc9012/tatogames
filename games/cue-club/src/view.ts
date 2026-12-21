import {
  CubeCamera, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, PointLight, Raycaster, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3,
  WebGLCubeRenderTarget, WebGLRenderer, type CanvasTexture, type IUniform,
} from 'three'

import { buildCue, buildTable } from './bed.ts'
import { ballPaint, snookerPaints, softShadow, texture } from './materials.ts'
import type { Ball } from './physics.ts'
import { room } from './room.ts'
import { valueOf } from './snooker-table.ts'
import type { Aim } from './stroke.ts'
import { cueLine, poolTable, radius, type Point, type Table } from './table.ts'

const up = new Vector3(0, 1, 0)
const ballGeometry = new SphereGeometry(radius, 64, 48)
const shadowGeometry = new PlaneGeometry(0.167, 0.167)

// A static room reflection plus analytic overhead strip lights. The highlights
// move across the resin with the camera, independently of the rolling decals.
function resin(paint: IUniform<CanvasTexture>, environment: WebGLCubeRenderTarget) {
  return new ShaderMaterial({
    uniforms: {
      paint,
      hall: { value: environment.texture },
    },
    vertexShader: `
      varying vec2 decal;
      varying vec3 pos, surface;

      void main() {
        decal = uv;
        pos = (modelMatrix * vec4(position, 1.)).xyz;
        surface = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D paint;
      uniform samplerCube hall;
      varying vec2 decal;
      varying vec3 pos, surface;

      void main() {
        vec3 n = normalize(surface);
        vec3 eye = normalize(cameraPosition - pos);
        vec3 ray = reflect(-eye, n);
        vec3 color = texture2D(paint, decal).rgb;
        float light = .095 + .91 * smoothstep(-.78, .95, n.y) + .085 * n.x;
        float fresnel = .042 + .45 * pow(1. - max(0., dot(eye, n)), 4.);
        vec3 reflected = textureCube(hall, ray).rgb;
        color = mix(color * light, reflected, fresnel);
        color += vec3(.006, .018, .059) * max(0., -n.y);
        color *= smoothstep(-1.11, -.59, n.y);

        vec2 panel = pos.xz + ray.xz * (1.31 - pos.y) / max(.001, ray.y);
        float band = abs(abs(panel.x) - .22);
        float row = abs(panel.y - .68 * clamp(floor(panel.y / .68 + .5), -1., 1.));
        float lamp = (1. - smoothstep(.058, .094, band)) * (1. - smoothstep(.20, .274, row));
        float glow = exp(-15. * band - 9. * max(0., row - .23));
        color += vec3(1., .96, .86) * (.76 * lamp + .13 * glow);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  })
}

const fov = 32
const tangent = Math.tan(MathUtils.degToRad(fov / 2))

export class View {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(fov, 1, 0.009, 24)
  private table = new Group()
  private layout = poolTable
  private poolBed = buildTable(poolTable)
  private snookerBed?: Group
  private poolResin: ShaderMaterial[] = []
  private snookerResin: ShaderMaterial[] = []
  private cue = buildCue()
  private environment = new WebGLCubeRenderTarget(256)
  private probe = new CubeCamera(0.01, 18, this.environment)
  private plainCue = ballPaint(0)
  private dottedCue = ballPaint(0, true)
  private cuePaint = { value: this.plainCue }
  private balls: Mesh[] = []
  private shadows: Mesh[] = []
  private width = 1
  private height = 1

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true })
    this.scene.add(new HemisphereLight(0xfff7e9, 0x9888ad, 1.14))

    for (const z of [-0.72, 0.72]) {
      const light = new PointLight(0xfff4e1, 4.8, 5)
      light.position.set(0, 1.35, z)
      this.scene.add(light)
    }

    this.scene.add(room(), this.poolBed)
    this.probe.position.y = 0.12
    this.reflect()
    canvas.addEventListener('webglcontextrestored', () => this.reflect())

    const contact = new MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false })
    for (let id = 0; id <= 21; id++) {
      if (id <= 15) {
        const paint = id === 0 ? this.cuePaint : { value: ballPaint(id) }
        this.poolResin.push(resin(paint, this.environment))
      }
      const sphere = new Mesh(ballGeometry, this.poolResin[id] ?? this.poolResin[0]!)
      const shadow = new Mesh(shadowGeometry, contact)
      shadow.rotation.x = -Math.PI / 2
      this.table.add(sphere, shadow)
      this.balls.push(sphere)
      this.shadows.push(shadow)
    }

    this.table.add(this.cue)
    this.scene.add(this.table)
    this.resize()
  }

  private switchTable(layout: Table) {
    if (layout === this.layout) return
    if (!this.snookerBed) {
      this.snookerBed = buildTable(layout)
      this.scene.add(this.snookerBed)
      // Unnumbered reds share a single material, as do the two cue balls.
      this.snookerResin = snookerPaints.map((color, value) => {
        if (value === 0) return this.poolResin[0]!
        const paint = texture(2, 2, ctx => {
          ctx.fillStyle = color
          ctx.fillRect(0, 0, 2, 2)
        })
        return resin({ value: paint }, this.environment)
      })
    }

    this.layout = layout
    this.poolBed.visible = !layout.snooker
    this.snookerBed.visible = layout.snooker
    for (const [id, mesh] of this.balls.entries()) {
      if (layout.snooker) mesh.material = this.snookerResin[id ? valueOf(id) : 0]!
      else if (id <= 15) mesh.material = this.poolResin[id]!
      mesh.scale.setScalar(layout.radius / radius)
      this.shadows[id]!.scale.setScalar(layout.radius / radius)
    }
    this.reflect()
  }

  private reflect() {
    this.table.visible = false
    this.probe.update(this.renderer, this.scene)
    this.table.visible = true
  }

  setCueDots(enabled: boolean) {
    this.cuePaint.value = enabled ? this.dottedCue : this.plainCue
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.renderer.domElement
    if (!width || !height) return

    this.width = width
    this.height = height
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3_000_000 / (width * height))))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  project(point: Point, height = this.layout.radius) {
    const p = new Vector3(point.x, height, point.z).applyMatrix4(this.camera.matrixWorldInverse)
    const radius = this.layout.radius * this.camera.projectionMatrix.elements[5] * this.height / (-2 * p.z)
    p.applyMatrix4(this.camera.projectionMatrix)
    if (p.z < -1 || p.z > 1) return null

    return { x: (p.x + 1) * this.width / 2, y: (1 - p.y) * this.height / 2, radius }
  }

  // Used in the top-down layout editor and call mode. Pick on the plane
  // of ball centres so a drag does not jump when the table is resized.
  unproject(x: number, y: number) {
    const cursor = new Vector2(2 * x / this.width - 1, 1 - 2 * y / this.height)
    const ray = new Raycaster()
    ray.setFromCamera(cursor, this.camera)
    const { direction, origin } = ray.ray
    const t = (this.layout.radius - origin.y) / direction.y

    return { x: origin.x + t * direction.x, z: origin.z + t * direction.z }
  }

  private positionCue(balls: Ball[], ball: Point, aim: Aim, pull: number) {
    const { radius, cueClearance } = this.layout
    const { x, z, sin, cos, distance } = cueLine(ball, aim.angle, aim.side, this.layout)
    const tipHeight = radius * (1 + aim.top)
    let lift = Math.max(0.047, Math.atan2(cueClearance - tipHeight, distance))

    for (const other of balls) {
      if (!other.id || other.pocket !== null) continue
      const dx = other.x - x
      const dz = other.z - z
      const behind = dz * cos - dx * sin
      const lateral = dx * cos + dz * sin
      const clearance = (radius + 0.009) ** 2 - lateral ** 2

      if (behind > 0 && clearance > 0) {
        lift = Math.max(lift, Math.atan2(radius + Math.sqrt(clearance) - tipHeight, behind))
      }
    }

    const axis = new Vector3(-sin * Math.cos(lift), Math.sin(lift), cos * Math.cos(lift))
    const depth = Math.sqrt(1 - aim.side ** 2 - aim.top ** 2) * radius
    this.cue.position.set(x, radius, z)
    this.cue.position.addScaledVector(new Vector3(sin * Math.sin(lift), Math.cos(lift), -cos * Math.sin(lift)), radius * aim.top)
    this.cue.position.addScaledVector(axis, depth + 0.008 + pull)
    this.cue.quaternion.setFromUnitVectors(up, axis)

    return lift
  }

  private lineUp(focus: Point, aim: Aim, lift: number, rise: number) {
    const { radius, halfWidth, halfLength } = this.layout
    const sin = Math.sin(aim.angle)
    const cos = Math.cos(aim.angle)
    const tilt = Math.max(aim.tilt, lift + 0.085)

    // Keep the eye in front of the club furniture, even at maximum zoom out.
    const back = Math.min(aim.distance * Math.cos(tilt),
      (2.72 + Math.sign(sin) * focus.x) / Math.abs(sin),
      (2.72 - Math.sign(cos) * focus.z) / Math.abs(cos))

    this.camera.position.set(focus.x - sin * back, radius + back * Math.tan(tilt), focus.z + cos * back)
    this.camera.rotation.set(-tilt + 0.057, -aim.angle, 0, 'YXZ')

    if (!rise) return

    // Frame the near and far pocket rows between the two HUD bars. The
    // horizontal extent also depends on the direction of an oblique shot.
    const height = 2.36
    const distance = 2.94
    const x = halfWidth + 0.092
    const z = halfLength + 0.092
    const depth = Math.abs(sin) * x + Math.abs(cos) * z
    const near = Math.atan2(height, distance - depth)
    const far = Math.atan2(height, distance + depth)
    const pitch = (near + far) / 2
    let angle = (near - far) / 0.76

    for (const u of [-x, x]) {
      for (const v of [-z, z]) {
        const horizontal = Math.abs(cos * u + sin * v)
        const forward = distance + sin * u - cos * v
        const range = forward * Math.cos(pitch) + height * Math.sin(pitch)
        angle = Math.max(angle, 2 * Math.atan2(horizontal, range * this.camera.aspect * 0.93))
      }
    }

    this.camera.position.lerp(new Vector3(-sin * distance, radius + height, cos * distance), rise)
    this.camera.rotation.x = MathUtils.lerp(this.camera.rotation.x, -pitch, rise)
    this.camera.fov = MathUtils.lerp(fov, MathUtils.radToDeg(angle), rise)
  }

  draw(balls: Ball[], focus: Point, aim: Aim, overhead: boolean, pull: number | null, rise: number, layout: Table) {
    this.switchTable(layout)
    const { radius, pockets, halfWidth, halfLength } = layout
    for (const [id, mesh] of this.balls.entries()) {
      const b = balls[id]
      const shadow = this.shadows[id]!
      mesh.visible = !!b && b.fall < 1
      shadow.visible = b?.pocket === null
      if (!b || !mesh.visible) continue

      mesh.position.set(b.x, radius, b.z)
      mesh.quaternion.fromArray(b.rotation)
      mesh.rotateY(b.id === 1 ? -0.15 : Math.sin(b.id * 11) * 1.6)
      mesh.rotateZ(Math.sin(b.id * 3) * 1.2)
      mesh.rotateX(0.25 * Math.cos(b.id * 5))
      shadow.position.set(b.x, 0.00025, b.z)

      if (b.pocket !== null) {
        const p = pockets[b.pocket]!
        mesh.position.lerp(new Vector3(p.x, radius, p.z), Math.min(1, b.fall * 2.7))
        mesh.position.y -= 0.25 * b.fall ** 2
      }
    }

    this.cue.visible = pull !== null
    const lift = pull === null ? 0 : this.positionCue(balls, focus, aim, pull)

    this.camera.fov = fov
    if (overhead) {
      const height = Math.max(halfWidth + (layout.snooker ? 0.58 : 0.48), (halfLength + 0.31) / this.camera.aspect) / tangent
      this.camera.position.set(0, height, 0)
      this.camera.up.set(-1, 0, 0)
      this.camera.lookAt(0, 0, 0)
    } else {
      this.camera.up.copy(up)
      this.lineUp(focus, aim, lift, rise)
    }

    this.camera.updateProjectionMatrix()
    this.renderer.render(this.scene, this.camera)
  }
}
