import {
  Color, CubeCamera, Euler, Group, HemisphereLight, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  PerspectiveCamera, PlaneGeometry, PointLight, Quaternion, Raycaster, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4,
  WebGLCubeRenderTarget, WebGLRenderer, type CanvasTexture, type IUniform,
} from 'three'

import { buildCue, buildTable } from './bed.ts'
import { ballPaint, feltColor, shaftShadow, snookerPaints, softShadow, texture } from './materials.ts'
import type { Ball, ObjectPath } from './physics.ts'
import type { Quality } from './profile.ts'
import { room } from './room.ts'
import { valueOf } from './snooker-table.ts'
import { restingTilt, type Aim } from './stroke.ts'
import { cueLine, poolTable, radius, type Point, type Table } from './table.ts'

const up = new Vector3(0, 1, 0)
const closeBall = new SphereGeometry(radius, 64, 48)
const midBall = new SphereGeometry(radius, 32, 24)
const farBall = new SphereGeometry(radius, 20, 14)
const shadowGeometry = new PlaneGeometry(0.167, 0.167)
const qualityLimits = {
  performance: { ratio: 1, pixels: 1_050_000 },
  balanced: { ratio: 1.5, pixels: 2_400_000 },
  high: { ratio: 2, pixels: 4_800_000 },
}

// A static room reflection plus analytic overhead strip lights. The highlights
// move across the resin with the camera, independently of the rolling decals.
function resin(paint: IUniform<CanvasTexture>, environment: WebGLCubeRenderTarget, felt: IUniform<Color>) {
  return new ShaderMaterial({
    uniforms: {
      paint,
      felt,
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
      uniform vec3 felt;
      varying vec2 decal;
      varying vec3 pos, surface;

      void main() {
        vec3 n = normalize(surface);
        vec3 eye = normalize(cameraPosition - pos);
        vec3 ray = reflect(-eye, n);
        vec3 color = texture2D(paint, decal).rgb;
        float key = dot(n, normalize(vec3(-pos.x, 1.35, -.46 * pos.z)));
        float light = .14 + .9 * smoothstep(-.69, .92, key) + .045 * n.x;
        float rim = pow(1. - clamp(dot(eye, n), 0., 1.), 4.);

        // Intersect the reflected ray with the walls and bed before
        // sampling the single room probe, so the reflection has parallax.
        vec3 wall = mix(vec3(-3.84, 0., -3.84), vec3(3.84, 2.4, 3.84), step(0., ray));
        vec3 range = abs(wall - pos) / max(vec3(.0001), abs(ray));
        vec3 point = pos + ray * min(range.y, min(range.x, range.z));
        vec3 reflected = textureCube(hall, point - vec3(0., .12, 0.)).rgb;
        color = mix(color * light, reflected, .067 + .56 * rim);
        color += felt * (.12 + .17 * color) * max(0., -n.y);
        color += vec3(.035, .032, .027) * rim;
        color *= smoothstep(-1.06, -.61, n.y);

        vec2 panel = pos.xz + ray.xz * (1.31 - pos.y) / max(.001, ray.y);
        float band = abs(abs(panel.x) - .22);
        float row = abs(panel.y - .68 * clamp(floor(panel.y / .68 + .5), -1., 1.));
        vec2 blur = clamp(fwidth(panel) * .38, .017, .13);
        float lamp = (1. - smoothstep(.066 - blur.x, .066 + blur.x, band))
          * (1. - smoothstep(.21 - blur.y, .21 + blur.y, row));
        float glow = exp(-15. * band - 9. * max(0., row - .23));
        color += vec3(1., .96, .86) * (1.08 * lamp + .18 * glow);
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
  private guide = new Vector4(0, 0, 0, 0)
  private poolBed = buildTable(poolTable, this.guide)
  private snookerBed?: Group
  private poolResin: ShaderMaterial[] = []
  private snookerResin: ShaderMaterial[] = []
  private felt = { value: new Color(feltColor(false)) }
  private cue = buildCue()
  private cueShade = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({
    map: shaftShadow(), transparent: true, depthWrite: false,
  }))
  private environment = new WebGLCubeRenderTarget(256)
  private probe = new CubeCamera(0.01, 18, this.environment)
  private plainCue = ballPaint(0)
  private dottedCue = ballPaint(0, true)
  private cuePaint = { value: this.plainCue }
  private balls: Mesh[] = []
  private markings: Quaternion[] = []
  private cueShadow: Mesh<PlaneGeometry, MeshBasicMaterial>
  private shadows: InstancedMesh<PlaneGeometry, MeshBasicMaterial>
  private shadowPose = new Matrix4().makeRotationX(-Math.PI / 2)
  private width = 1
  private height = 1

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, quality: Quality) {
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
    this.cueShadow = new Mesh(shadowGeometry, contact.clone())
    this.cueShadow.rotation.x = -Math.PI / 2
    this.shadows = new InstancedMesh(shadowGeometry, contact, 21)
    this.shadows.frustumCulled = false
    for (let id = 0; id <= 21; id++) {
      if (id <= 15) {
        const paint = id === 0 ? this.cuePaint : { value: ballPaint(id) }
        this.poolResin.push(resin(paint, this.environment, this.felt))
      }
      const sphere = new Mesh(midBall, this.poolResin[id] ?? this.poolResin[0]!)
      this.table.add(sphere)
      this.balls.push(sphere)
      this.markings.push(new Quaternion().setFromEuler(new Euler(
        0.25 * Math.cos(id * 5), id === 1 ? -0.15 : Math.sin(id * 11) * 1.6, Math.sin(id * 3) * 1.2, 'YZX',
      )))
    }

    this.table.add(this.cue, this.cueShade, this.cueShadow, this.shadows)
    this.scene.add(this.table)
    this.resize(quality)
  }

  private switchTable(layout: Table) {
    if (layout === this.layout) return
    if (!this.snookerBed) {
      this.snookerBed = buildTable(layout, this.guide)
      this.scene.add(this.snookerBed)
      // Unnumbered reds share a single material, as do the two cue balls.
      this.snookerResin = snookerPaints.map((color, value) => {
        if (value === 0) return this.poolResin[0]!
        const paint = texture(2, 2, ctx => {
          ctx.fillStyle = color
          ctx.fillRect(0, 0, 2, 2)
        })
        return resin({ value: paint }, this.environment, this.felt)
      })
    }

    this.layout = layout
    this.felt.value.set(feltColor(layout.snooker))
    this.poolBed.visible = !layout.snooker
    this.snookerBed.visible = layout.snooker
    this.shadowPose.makeRotationX(-Math.PI / 2).scale(new Vector3().setScalar(layout.radius / radius))
    for (const [id, mesh] of this.balls.entries()) {
      if (layout.snooker) mesh.material = this.snookerResin[id ? valueOf(id) : 0]!
      else if (id <= 15) mesh.material = this.poolResin[id]!
      mesh.scale.setScalar(layout.radius / radius)
    }
    this.reflect()
  }

  private reflect() {
    // Never bake a transient practice guide into the room reflection.
    this.guide.set(0, 0, 0, 0)
    this.table.visible = false
    this.probe.update(this.renderer, this.scene)
    this.table.visible = true
  }

  setCueDots(enabled: boolean) {
    this.cuePaint.value = enabled ? this.dottedCue : this.plainCue
  }

  resize(quality: Quality) {
    const { clientWidth: width, clientHeight: height } = this.renderer.domElement
    if (!width || !height) return

    this.width = width
    this.height = height
    const { ratio, pixels } = qualityLimits[quality]
    this.renderer.setDrawingBufferSize(width, height, Math.min(devicePixelRatio, ratio, Math.sqrt(pixels / (width * height))))
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  project(point: Point, height = this.layout.radius) {
    const p = new Vector3(point.x, height, point.z).project(this.camera)
    if (p.z < -1 || p.z > 1) return null

    return { x: (p.x + 1) * this.width / 2, y: (1 - p.y) * this.height / 2 }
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

  private positionCue(ball: Point, aim: Aim, pull: number) {
    const { radius } = this.layout
    const { x, z, sin, cos, distance } = cueLine(ball, aim.angle, aim.side, this.layout)
    const lift = Math.max(restingTilt, aim.elevation)
    const axis = new Vector3(-sin * Math.cos(lift), Math.sin(lift), cos * Math.cos(lift))
    const depth = Math.sqrt(1 - aim.side ** 2 - aim.top ** 2) * radius
    this.cue.position.set(x, radius, z)
    this.cue.position.addScaledVector(new Vector3(sin * Math.sin(lift), Math.cos(lift), -cos * Math.sin(lift)), radius * aim.top)
    this.cue.position.addScaledVector(axis, depth + 0.008 + pull)
    this.cue.quaternion.setFromUnitVectors(up, axis)

    const tip = this.cue.position
    const start = (tip.z - z) * cos - (tip.x - x) * sin
    const span = Math.min(distance - start, 1.47 * Math.cos(lift), 0.095 / Math.tan(lift))
    const shade = this.cueShade
    shade.visible = span > 0 && tip.y < 0.13
    if (shade.visible) {
      shade.position.set(tip.x - sin * span / 2, 0.0004, tip.z + cos * span / 2)
      shade.rotation.set(-Math.PI / 2, -aim.angle, 0, 'YXZ')
      shade.scale.set(0.033 + tip.y * 0.55, span, 1)
      shade.material.opacity = 0.56 * (1 - tip.y / 0.13)
    }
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

  draw(balls: Ball[], focus: Point, aim: Aim, overhead: boolean, pull: number | null, rise: number, layout: Table,
    path: ObjectPath | null) {
    this.switchTable(layout)
    if (path) {
      const { x, z } = path.target
      this.guide.set(x, z, path.x - x, path.z - z)
    } else this.guide.set(0, 0, 0, 0)

    const { radius, pockets, halfWidth, halfLength } = layout
    this.cue.visible = this.cueShade.visible = pull !== null
    if (pull !== null) this.positionCue(focus, aim, pull)

    this.camera.fov = fov
    if (overhead) {
      const height = Math.max(halfWidth + (layout.snooker ? 0.58 : 0.48), (halfLength + 0.31) / this.camera.aspect) / tangent
      this.camera.position.set(0, height, 0)
      this.camera.up.set(-1, 0, 0)
      this.camera.lookAt(0, 0, 0)
    } else {
      this.camera.up.copy(up)
      this.lineUp(focus, aim, Math.max(restingTilt, aim.elevation), rise)
    }

    this.camera.updateProjectionMatrix()
    const projected = radius * this.height * this.renderer.getPixelRatio() * this.camera.projectionMatrix.elements[5] / 2
    this.shadows.count = 0
    this.cueShadow.visible = balls[0]!.pocket === null
    for (const [id, mesh] of this.balls.entries()) {
      const b = balls[id]
      mesh.visible = !!b && b.fall < 1
      if (!b || !mesh.visible) continue

      mesh.position.set(b.x, radius + b.height, b.z)
      mesh.quaternion.fromArray(b.rotation).multiply(this.markings[id]!)
      // Select tessellation by rendered radius in pixels, not table dimensions.
      const pixels = projected / this.camera.position.distanceTo(mesh.position)
      mesh.geometry = pixels > 52 ? closeBall : pixels > 19 ? midBall : farBall

      if (b.pocket !== null) {
        const p = pockets[b.pocket]!
        mesh.position.lerp(new Vector3(p.x, radius, p.z), Math.min(1, b.fall * 2.7))
        mesh.position.y -= 0.25 * b.fall ** 2
      } else if (id) {
        this.shadowPose.setPosition(b.x * 1.013, 0.00025, b.z * 1.008)
        this.shadows.setMatrixAt(this.shadows.count++, this.shadowPose)
      } else {
        // Only the airborne cue shadow needs its own varying opacity.
        const spread = 1 + b.height / radius
        this.cueShadow.position.set(b.x + b.x * 0.013 * spread, 0.00025, b.z + b.z * 0.008 * spread)
        this.cueShadow.scale.setScalar(radius / poolTable.radius * Math.sqrt(spread))
        this.cueShadow.material.opacity = 1 / spread
      }
    }

    this.shadows.instanceMatrix.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
  }
}
