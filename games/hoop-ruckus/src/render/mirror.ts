import {
  DepthTexture, Matrix4, PerspectiveCamera, Plane, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4, type Scene, type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

import { bright } from './buffers.ts'
import { reflected } from './surface.ts'

const up = new Vector3(0, 1, 0)
const ahead = new Vector3()
const plane = new Plane()
const cut = new Vector4()
const corner = new Vector4()

// A varnished floor blurs things more the higher above it they are. Seen at a low angle, it
// also smears them more up and down than sideways.
const smear = `
  varying vec2 vUv;
  uniform sampler2D source, depthMap;
  uniform mat4 unproject;
  uniform vec2 way;
  uniform float eye;
  float blur(vec2 uv) {
    vec4 point = unproject * vec4(vec3(uv, textureLod(depthMap, uv, 0.0).r) * 2.0 - 1.0, 1.0);
    float height = max(0.0, point.y / point.w);
    return height / (height + eye);
  }
  void main() {
    float mine = blur(vUv);
    vec3 sum = vec3(0.0);
    float weight = 0.0;
    for (int i = -taps; i <= taps; i++) {
      float t = float(i) / float(taps);
      vec2 at = vUv + way * t * mine;
      // Something close to the floor stays sharp, so it must not leak into what is far behind it.
      float share = exp(-2.5 * t * t) * clamp(blur(at) / max(mine, 1e-3), 0.08, 1.0);
      sum += min(textureLod(source, at, 0.0).rgb, vec3(8.0)) * share;
      weight += share;
    }
    gl_FragColor = vec4(sum / weight, 1.0);
  }`

// What the floor shows: everything above it, drawn again by a camera as far below the floor as
// the real one is above. That picture is flipped left to right.
export class Mirror {
  private camera = new PerspectiveCamera()
  private sharp: WebGLRenderTarget
  private half: WebGLRenderTarget
  private soft: WebGLRenderTarget
  private smear: FullScreenQuad

  constructor(renderer: WebGLRenderer) {
    this.sharp = bright(renderer, { depthBuffer: true, depthTexture: new DepthTexture(1, 1, UnsignedIntType) })
    this.half = bright(renderer)
    this.soft = bright(renderer)
    this.smear = new FullScreenQuad(new ShaderMaterial({
      defines: { taps: 7 },
      uniforms: { source: { value: null }, depthMap: { value: this.sharp.depthTexture }, unproject: { value: new Matrix4() }, way: { value: new Vector2() }, eye: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: smear, depthTest: false, depthWrite: false,
    }))
  }

  resize(width: number, height: number) {
    for (const each of [this.sharp, this.half, this.soft]) each.setSize(width, height)
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, pixels: Vector2) {
    this.aim(camera)
    renderer.setRenderTarget(this.sharp)
    renderer.render(scene, this.camera)

    const { uniforms } = this.smear.material as ShaderMaterial
    uniforms.unproject!.value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse)
    uniforms.eye!.value = Math.max(0.5, camera.position.y)
    // How far a hoop's height is smeared, as a share of the picture.
    const reach = 0.05 * camera.projectionMatrix.elements[5]!
    for (const [from, to, x, y] of [[this.sharp, this.half, reach * 0.4 * this.sharp.height / this.sharp.width, 0], [this.half, this.soft, 0, reach]] as const) {
      uniforms.source!.value = from.texture
      uniforms.way!.value.set(x, y)
      renderer.setRenderTarget(to)
      this.smear.render(renderer)
    }
    reflected.mirror.value = this.soft.texture
    reflected.mirrorScale.value.set(1 / pixels.x, 1 / pixels.y)
  }

  private aim(from: PerspectiveCamera) {
    const { camera } = this
    from.updateMatrixWorld()
    from.getWorldDirection(ahead)
    camera.position.setFromMatrixPosition(from.matrixWorld).reflect(up)
    camera.up.setFromMatrixColumn(from.matrixWorld, 1).reflect(up)
    camera.lookAt(ahead.reflect(up).add(camera.position))
    camera.updateMatrixWorld()

    const projection = camera.projectionMatrix.copy(from.projectionMatrix)
    const { elements } = projection
    // A picture shifted to one side has to shift to the other in the mirror.
    elements[8] = -elements[8]!

    // Tilt the near plane to lie in the floor, which leaves out everything below it.
    plane.set(up, 0).applyMatrix4(camera.matrixWorldInverse)
    cut.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    corner.set((Math.sign(cut.x) + elements[8]) / elements[0]!, (Math.sign(cut.y) + elements[9]!) / elements[5]!, -1, (1 + elements[10]!) / elements[14]!)
    cut.multiplyScalar(2 / cut.dot(corner))
    elements[2] = cut.x
    elements[6] = cut.y
    elements[10] = cut.z + 1
    elements[14] = cut.w
    camera.projectionMatrixInverse.copy(projection).invert()
  }

  dispose() {
    this.sharp.depthTexture?.dispose()
    for (const each of [this.sharp, this.half, this.soft]) each.dispose()
    this.smear.material.dispose()
    this.smear.dispose()
    reflected.mirror.value = null
    reflected.mirrorScale.value.set(0, 0)
  }
}
