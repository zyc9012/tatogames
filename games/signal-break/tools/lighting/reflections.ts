import { PMREMGenerator, Scene, WebGLRenderer, WebGLRenderTarget, type CubeTexture } from 'three'
import type { MapId } from '../../src/maps/index.ts'
import { fullscreen } from '../../src/render/bloom.ts'
import { captureSheet, probeSize, radianceScale, roughnessSteps } from '../../src/render/reflections.ts'
import { filterSurfaces } from '../../src/render/surfaces.ts'
import type { Subject } from './subject.ts'
import { download } from './survey.ts'

export async function capture(map: MapId) {
  const { subject }: { subject: Subject } = await import(`./maps/${map}.ts`)
  const { probes } = subject
  const renderer = new WebGLRenderer()
  if (!renderer.extensions.has('EXT_color_buffer_float')) throw new Error('Baking needs floating-point render targets')
  const scene = new Scene()
  const { light, scenery } = await subject.stage(scene, renderer)
  renderer.shadowMap.type = light.resize('balanced')
  scenery.resize(256, 0)
  scenery.animate(0, true)
  scene.add(scenery.group)
  filterSurfaces(light.sunlight, scene)

  // Capture only the static environment, without the player, postprocessing
  // or a previous generation of probes. GGX filtering happens offline.
  const pmrem = new PMREMGenerator(renderer)
  const image: { value: CubeTexture | null } = { value: null }
  const mip = { value: 0 }
  const target = new WebGLRenderTarget(probeSize, probeSize, { depthBuffer: false })
  const flatten = fullscreen({ image, mip }, `
    uniform samplerCube image;
    uniform float mip;
    void main() {
      vec2 xy = (gl_FragCoord.xy - .5) * (2.0 / ${probeSize - 1}.0) - 1.0;
      vec3 ray = vec3(xy, 1.0 - abs(xy.x) - abs(xy.y));
      if (ray.z < 0.0) ray.xy = (1.0 - abs(ray.yx)) * sign(ray.xy);
      vec3 rgb = textureLod(image, normalize(ray), mip).rgb;
      gl_FragColor = vec4(sqrt(max(vec3(0.0), rgb / ${radianceScale}.0)), 1.0);
    }`)

  const pixels = new Uint8Array(probeSize * probeSize * 4)
  const sheet = captureSheet(probes.length)
  const { width, height } = sheet
  const data = new ImageData(width, height)
  for (const [id, { eye }] of probes.entries()) {
    const { x, y } = sheet.at(id)
    let total = 0
    const filtered = pmrem.fromScene(scene, 0, .05, 295, { position: eye })
    image.value = filtered.texture
    const maxLod = filtered.texture.mipmaps.length - 1
    for (let i = 0; i < roughnessSteps; i++) {
      const r = i / (roughnessSteps - 1)
      mip.value = maxLod * r * (2 - r)
      renderer.setRenderTarget(target)
      flatten.render(renderer)
      renderer.readRenderTargetPixels(target, 0, 0, probeSize, probeSize, pixels)
      for (let j = 0; j < probeSize * probeSize; j++) {
        const to = 4 * ((y + i * probeSize + Math.floor(j / probeSize)) * width + x + j % probeSize)
        for (let k = 0; k < 3; k++) total += data.data[to + k] = pixels[4 * j + k]!
        data.data[to + 3] = 255
      }
    }
    renderer.setRenderTarget(null)
    filtered.dispose()
    if (!total) throw new Error(`Empty capture at ${eye.toArray()}`)
  }
  const gl = renderer.getContext()
  if (gl.isContextLost() || gl.getError()) throw new Error('Reflection capture failed')
  target.dispose()
  pmrem.dispose()
  renderer.dispose()
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')!.putImageData(data, 0, 0)
  download('specular.png', [await canvas.convertToBlob()])
}
