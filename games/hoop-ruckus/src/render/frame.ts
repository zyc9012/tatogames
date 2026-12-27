import { ShaderMaterial, Vector2, type DirectionalLight, type PerspectiveCamera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

import { Bloom } from './bloom.ts'
import { bright } from './buffers.ts'
import { Mirror } from './mirror.ts'
import type { Quality } from './pace.ts'
import { reflected, veiled } from './surface.ts'
import { Veil } from './veil.ts'

// Lamps can be brighter than the screen while a picture is made. This brings it back down.
const develop = `
  varying vec2 vUv;
  uniform sampler2D picture, halo;
  uniform float glow;
  float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main() {
    vec3 color = textureLod(picture, vUv, 0.0).rgb + textureLod(halo, vUv, 0.0).rgb * glow;
    // A touch darker towards the corners.
    vec2 off = vUv - 0.5;
    color *= 1.0 - 0.34 * smoothstep(0.12, 0.62, dot(off, off));
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Noise finer than one step of the screen keeps skies from showing bands.
    gl_FragColor.rgb += (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 47.3) - 1.0) / 255.0;
  }`

const pixels = new Vector2()

// Makes one picture: works out the shade, paints everything with room for bright light, then
// adds the halo and brings it down to what a screen can show.
export class Frame {
  private renderer: WebGLRenderer
  private quality: Quality | null = null
  // Whether this device can draw anything brighter than white. A few old ones cannot.
  private able: boolean
  private veil = new Veil()
  private bloom: Bloom
  private mirror: Mirror
  private picture: WebGLRenderTarget
  private final: FullScreenQuad

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer
    this.bloom = new Bloom(renderer)
    this.mirror = new Mirror(renderer)
    // Only the smoothed colors are wanted, so nothing else has to leave the graphics card's cache.
    this.picture = bright(renderer, {
      samples: 4, depthBuffer: true, resolveDepthBuffer: false, storeMultisampledDepthBuffer: false, storeMultisampledColorBuffer: false,
    })
    this.final = new FullScreenQuad(new ShaderMaterial({
      uniforms: { picture: { value: this.picture.texture }, halo: { value: this.bloom.texture }, glow: { value: 0.16 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: develop, depthTest: false, depthWrite: false,
    }))
    this.able = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some(name => renderer.extensions.has(name))
  }

  // In CSS pixels. Shade and reflections are soft, so they need fewer pixels than the picture.
  resize(width: number, height: number, quality: Quality) {
    this.quality = quality
    this.renderer.getDrawingBufferSize(pixels)
    if (this.picture.samples !== quality.samples) {
      // The number of samples is fixed once the picture is on the graphics card.
      this.picture.dispose()
      this.picture.samples = quality.samples
    }
    this.picture.setSize(pixels.x, pixels.y)
    this.bloom.resize(pixels.x, pixels.y)
    this.mirror.resize(Math.round(pixels.x / 3), Math.round(pixels.y / 3))
    const scale = 0.7 * Math.min(1, pixels.x / width)
    this.veil.resize(Math.round(width * scale), Math.round(height * scale))
  }

  draw(scene: Scene, camera: PerspectiveCamera, sun: DirectionalLight) {
    const { renderer } = this
    if (!this.able) {
      renderer.render(scene, camera)
      return
    }
    renderer.getDrawingBufferSize(pixels)
    // One shadow map does for every pass.
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    // The veil only fits the real camera's picture.
    veiled.veilScale.value.set(0, 0)
    if (this.quality?.mirror) this.mirror.draw(renderer, scene, camera, pixels)
    else reflected.mirrorScale.value.set(0, 0)
    if (this.quality?.veil) this.veil.draw(renderer, scene, camera, sun, pixels)

    renderer.setRenderTarget(this.picture)
    renderer.render(scene, camera)
    this.bloom.draw(renderer, this.picture)
    renderer.setRenderTarget(null)
    this.final.render(renderer)
  }

  dispose() {
    this.renderer.shadowMap.autoUpdate = true
    this.veil.dispose()
    this.bloom.dispose()
    this.mirror.dispose()
    this.picture.dispose()
    this.final.material.dispose()
    this.final.dispose()
  }
}
