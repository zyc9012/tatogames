import { AdditiveBlending, NoBlending, ShaderMaterial, Vector2, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

import { bright } from './buffers.ts'

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

// Halves the picture with thirteen soft taps, so nothing small flickers as it moves. The first
// time it keeps only what is brighter than paper in the sun.
const shrink = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float first;
  vec3 tap(float x, float y) { return min(textureLod(source, vUv + vec2(x, y) * texel, 0.0).rgb, vec3(24.0)); }
  vec3 bright(vec3 color) {
    float peak = max(color.r, max(color.g, color.b));
    return first > 0.5 ? color * smoothstep(0.95, 2.0, peak) / (1.0 + 0.12 * peak) : color;
  }
  void main() {
    vec3 middle = tap(0.0, 0.0);
    vec3 inner = bright((tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0)) * 0.25);
    vec3 a = tap(-2.0, 0.0), b = tap(2.0, 0.0), c = tap(0.0, -2.0), d = tap(0.0, 2.0);
    vec3 outer = bright((tap(-2.0, -2.0) + a + c + middle) * 0.25) + bright((tap(2.0, -2.0) + b + c + middle) * 0.25)
      + bright((tap(-2.0, 2.0) + a + d + middle) * 0.25) + bright((tap(2.0, 2.0) + b + d + middle) * 0.25);
    gl_FragColor = vec4(inner * 0.5 + outer * 0.125, 1.0);
  }`

const spread = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float share;
  vec3 tap(float x, float y) { return textureLod(source, vUv + vec2(x, y) * texel, 0.0).rgb; }
  void main() {
    vec3 sum = tap(0.0, 0.0) * 4.0 + (tap(-1.0, 0.0) + tap(1.0, 0.0) + tap(0.0, -1.0) + tap(0.0, 1.0)) * 2.0
      + tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0);
    gl_FragColor = vec4(sum / 16.0 * share, 1.0);
  }`

const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, blending: typeof AdditiveBlending | typeof NoBlending) => new FullScreenQuad(new ShaderMaterial({
  uniforms: { source: { value: null }, texel: { value: new Vector2() }, ...uniforms }, vertexShader, fragmentShader, blending, depthTest: false, depthWrite: false,
}))

// The halo around lamps and sparks. The picture is halved again and again, then added back up,
// which spreads light wide without a wide blur.
export class Bloom {
  private sizes: WebGLRenderTarget[]
  private down = pass(shrink, { first: { value: 0 } }, NoBlending)
  private up = pass(spread, { share: { value: 1 } }, AdditiveBlending)

  constructor(renderer: WebGLRenderer) {
    this.sizes = Array.from({ length: 6 }, () => bright(renderer))
  }

  get texture() { return this.sizes[0]!.texture }

  resize(width: number, height: number) {
    this.sizes.forEach((size, i) => size.setSize(Math.max(1, width >> i + 1), Math.max(1, height >> i + 1)))
  }

  draw(renderer: WebGLRenderer, picture: WebGLRenderTarget) {
    const { sizes } = this
    const run = (quad: FullScreenQuad, from: WebGLRenderTarget, to: WebGLRenderTarget, values: Record<string, number>) => {
      const { uniforms } = quad.material as ShaderMaterial
      uniforms.source!.value = from.texture as Texture
      uniforms.texel!.value.set(1 / from.width, 1 / from.height)
      for (const [name, value] of Object.entries(values)) uniforms[name]!.value = value
      renderer.setRenderTarget(to)
      quad.render(renderer)
    }

    sizes.forEach((size, i) => run(this.down, sizes[i - 1] ?? picture, size, { first: i ? 0 : 1 }))
    const { autoClear } = renderer
    renderer.autoClear = false
    for (let i = sizes.length - 1; i > 0; i--) run(this.up, sizes[i]!, sizes[i - 1]!, { share: 0.85 })
    renderer.autoClear = autoClear
  }

  dispose() {
    for (const size of this.sizes) size.dispose()
    for (const quad of [this.down, this.up]) {
      quad.material.dispose()
      quad.dispose()
    }
  }
}
