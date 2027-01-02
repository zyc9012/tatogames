import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import {
  BasicShadowMap, Box3, Color, CompressedTexture, DataUtils, DepthTexture, DirectionalLight, EquirectangularReflectionMapping,
  Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Raycaster, RedFormat,
  RGBA_BPTC_Format, Scene, SRGBColorSpace, Texture, Vector3, WebGLRenderTarget,
} from 'three'
import { SunLight } from 'three/addons/lights/SunLight.js'

import { skyDome } from '../src/maps/daylight.ts'
import { solids } from '../src/maps/emberhalt/layout.ts'
import { hour } from '../src/maps/emberhalt/lighting.ts'
import { m, planSize, streets } from '../src/maps/emberhalt/plan.ts'
import { probes } from '../src/maps/emberhalt/probes.ts'
import { motes } from '../src/maps/motes.ts'
import { load, profile, save, storageWarning } from '../src/profile.ts'
import { ambientAt, probeDepth, probeLayout, probeVolume } from '../src/render/ambient.ts'
import { contactLimit } from '../src/render/contact.ts'
import { skyEnvironment } from '../src/render/materials.ts'
import { loadModel as fetchModel } from '../src/render/models.ts'
import { renderScale, type Quality } from '../src/render/quality.ts'
import { probeIndex, probeSize } from '../src/render/reflections.ts'
import { sunShadows, type ShadowRenderer } from '../src/render/sun.ts'
import { filterSurfaces } from '../src/render/surfaces.ts'
import { frameLimits, framePacer, summarize, type FrameTiming } from '../src/render/timing.ts'
import { ceilingAt, floorAt, trace } from '../src/simulation/collision.ts'
import { loadModel } from './model.ts'

test('graphics presets respect both pixel and texture limits without stretching the view', () => {
  function buffer(mode: Quality, width: number, height: number, density: number, limit = 8192) {
    const scale = renderScale(mode, width, height, density, limit)
    return [Math.floor(width * scale), Math.floor(height * scale)]
  }

  assert.deepEqual(buffer('performance', 1920, 1080, 1), [1600, 900])
  assert.deepEqual(buffer('balanced', 1920, 1080, 1), [1920, 1080])
  assert.deepEqual(buffer('balanced', 2560, 1440, 1), [2065, 1161])
  assert.equal(renderScale('balanced', 2560, 1440, 1, 8192, 2_073_600), .75)
  assert.equal(renderScale('high', 1920, 1080, 1, 8192, 2_073_600), 1.25)
  assert.deepEqual(buffer('high', 1920, 1080, 1), [2400, 1350])
  assert.deepEqual(buffer('high', 3840, 2160, 2), [3200, 1800])
  assert.deepEqual(buffer('high', 800, 600, 3), [1600, 1200])
  assert.deepEqual(buffer('high', 5120, 1440, 1, 4096), [4096, 1152])
  assert.deepEqual(buffer('high', 1440, 5120, 1, 4096), [1152, 4096])
})

test('draw pacing carries fractional refreshes without losing frames to clock rounding or catching up after a stall', () => {
  for (const refresh of [60, 120, 144, 165, 240]) {
    for (const limit of frameLimits) {
      const draw = framePacer(limit)
      let count = 0
      for (let i = 0; i < refresh * 10; i++) {
        if (draw(Math.round(i * 10000 / refresh) / 10)) count++
      }
      assert.equal(count, 10 * Math.min(refresh, limit || refresh), `${limit} FPS on ${refresh} Hz`)
    }
  }

  const draw = framePacer(60)
  assert.ok(draw(100))
  assert.ok(draw(357))
  assert.ok(!draw(364))
  assert.ok(draw(374))
})

test('frame diagnostics distinguish browser pacing, main-thread delays and sparse GPU samples', () => {
  const frames: FrameTiming[] = Array.from({ length: 200 }, () => ({ raf: 6, callback: 6, main: 2 }))
  assert.equal(summarize(frames.slice(0, 99))?.low, undefined)
  assert.equal(summarize(frames)?.gpu, undefined)

  frames[0] = { raf: 42, callback: 41, main: 8, gpu: 4 }
  frames[1] = { raf: 18, callback: 19, main: 16, gpu: 7 }
  for (let i = 2; i < 15; i++) frames[i]!.callback = 12
  const stats = summarize(frames)!
  assert.deepEqual(stats.raf, [6, 6, 42])
  assert.deepEqual(stats.callback, [6, 12, 41])
  assert.deepEqual(stats.main, [2, 2, 16])
  assert.deepEqual(stats.gpu, [4, 7, 7])
  assert.equal(stats.fps, 200000 / (198 * 6 + 60))
  assert.equal(stats.low, 1000 / 30)
  assert.equal(frames[0].raf, 42)
})

test('contact shadows stop before the false band on open water and track zoom and depth resolution', () => {
  const camera = new PerspectiveCamera(69, 16 / 9, .048, 295)
  // Flat water shadowed itself 14–22 m ahead at 900p.
  const limit = contactLimit(camera, 900)
  assert.ok(limit / 2 > 4 && limit < 14)
  assert.ok(contactLimit(camera, 1350) > 15)

  camera.fov = 46
  camera.updateProjectionMatrix()
  assert.ok(contactLimit(camera, 900) > 15)
  assert.ok(contactLimit(camera, 1800) < 60)
})

test('light probes keep signed and unsigned channels apart without bleeding between slices', () => {
  const side = m(planSize)
  const height = 16
  const plane = side * height * 4
  const source = new Uint8ClampedArray(plane * side * 9).fill(128)
  // At the north edge, the fourth coefficient component shares a
  // packed RGBA texel with the base light. The fifth starts the next volume.
  source[0] = 100
  source[side * 4] = 75
  source[(side - 1) * 9 * side * 4] = 40

  const texture = probeVolume(source)
  const { data } = texture.image
  assert.ok(data instanceof Uint16Array)
  const sample = (index: number) => DataUtils.fromHalfFloat(data[index]!)
  assert.equal(sample(plane), 1.25)
  assert.equal(sample(plane + 3), -.5)
  assert.equal(sample(0), sample(plane))
  assert.equal(sample((side + 1) * plane), .5)

  // A moving puff interpolates the same cells as the GPU.
  const first = ambientAt(texture, { x: .5, y: -1.5, z: .5 }, new Color())
  const last = ambientAt(texture, { x: 1.5, y: -1.5, z: .5 }, new Color())
  const middle = ambientAt(texture, { x: 1, y: -1.5, z: .5 }, new Color())
  assert.ok(first.r < middle.r && middle.r < last.r)
  assert.ok(Math.abs(first.lerp(last, .5).r - middle.r) < 1e-6)
})

test('a light volume repeats its last layer above the end of the data', () => {
  const side = m(planSize)
  const layer = side * side * 9 * 4
  const source = new Uint8ClampedArray(2 * layer).fill(128)
  source[0] = 40
  source[layer] = 80

  const { data } = probeVolume(source).image
  assert.ok(data instanceof Uint16Array)
  assert.deepEqual([0, 1, 2, 15].map(y => DataUtils.fromHalfFloat(data[(16 + y) * side * 4]!)), [.5, 1, 1, 1])
  assert.throws(() => probeVolume(source.subarray(4)), /probe data length/)
})

test('a map with a mine keeps its light by its own size and from its lowest floor up', () => {
  const extent = { east: 3, south: 2, bottom: -4, top: 0, eaves: -1 }
  const { width, depth, stored } = probeLayout(extent)
  const layer = 4 * 9 * width * depth
  const texture = probeVolume(Uint8ClampedArray.from({ length: stored * layer }, (_, i) => 40 * (1 + Math.floor(i / layer))), extent)
  assert.deepEqual([texture.image.width, texture.image.height, texture.image.depth], [3, 4, probeDepth(extent)])
  const at = (y: number) => ambientAt(texture, { x: 1.5, y, z: 1.5 }, new Color()).r
  assert.ok(at(-3.5) < at(-2.5) && at(-2.5) < at(-1.5) && at(-1.5) === at(-.5))
})

test('reflections of a long map with a mine below it are indexed for each storey', () => {
  const room = (y0: number, y1: number) => ({
    bounds: new Box3(new Vector3(140, y0, 10), new Vector3(150, y1, 20)), eye: new Vector3(145, y0 + 1.6, 15), influence: 1,
  })
  const index = probeIndex([room(0, 3), room(-6, -.45)], -.35)
  assert.equal(index.length, 4 * 4 * probeSize ** 2)
  const cell = (page: number) => [...index.subarray(4 * (17 + (15 + page * probeSize) * probeSize)).subarray(0, 4)]
  // Two slices side by side for the ground, then two for the mine.
  assert.deepEqual([0, 1, 2, 3].map(cell), [[0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], [2, 0, 0, 0]])
})

test('models load whether or not the server has already undone their gzip', async () => {
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ name: 'Kit' }] }).padEnd(64))
  const header = Buffer.from(Uint32Array.of(0x46546c67, 2, 20 + json.length, json.length, 0x4e4f534a).buffer)
  const model = Buffer.concat([header, json])

  for (const file of [model, gzipSync(model)]) {
    assert.equal((await fetchModel(`data:;base64,${file.toString('base64')}`)).scene.name, 'Kit')
  }
})

test('reflection captures have clear sight and adjacent cells overlap at room and stair transitions', () => {
  const index = probeIndex(probes)
  function candidates(x: number, z: number) {
    const offset = 4 * (Math.floor(x) + Math.floor(z) * probeSize)
    return index.slice(offset, offset + 4).filter(id => id !== 0)
  }
  for (const [i, { eye, bounds }] of probes.entries()) {
    assert.ok(bounds.containsPoint(eye))
    assert.ok(eye.y - floorAt(solids, eye, 0) > .5)
    assert.ok(ceilingAt(solids, eye) - eye.y > .5)
    assert.ok(candidates(eye.x, eye.z).includes(i + 1))
  }
  for (const [x, z] of [[140, 350], [531, 462], [236, 329]] as const) {
    const neighbours = candidates(m(x), m(z))
    assert.ok(neighbours.length >= 2 && new Set(neighbours).size === neighbours.length)
  }
  assert.equal(candidates(m(745), m(50)).length, 0)
})

test('sky lighting reuses the 1K compressed mip without shrinking the visible panorama', () => {
  const levels = [4096, 2048, 1024, 512].map(width => ({ width, height: width / 2, data: new Uint8Array() }))
  const dome = new CompressedTexture(levels, 4096, 2048, RGBA_BPTC_Format)
  const sky = skyEnvironment(dome)
  assert.ok(sky instanceof CompressedTexture)
  assert.equal(sky.mapping, EquirectangularReflectionMapping)
  assert.equal(sky.colorSpace, SRGBColorSpace)
  assert.equal(sky.format, dome.format)
  assert.equal(sky.image.width, 1024)
  assert.equal(sky.mipmaps.length, 1)
  assert.equal(sky.mipmaps[0]!.data, levels[2]!.data)
  assert.equal(dome.image.width, 4096)
  assert.equal(dome.mipmaps.length, 4)
  assert.throws(() => skyEnvironment(new CompressedTexture(levels.slice(0, 2), 4096, 2048)), /sky mip/)
})

test('a map can warm its sun without changing how the plain sun lights smoke, dust and the held gun', () => {
  assert.deepEqual(sunShadows(new Scene(), 8192, hour.sunlight).warmth.toArray(), [1, 1, 1])
  const { warmth } = sunShadows(new Scene(), 8192, hour.sunlight, { color: 0xffd5a5, strength: 4.59 })
  assert.ok(warmth.r > warmth.g && warmth.g > warmth.b, warmth.toArray().join())
  // The warmer sun is as bright as the plain one.
  const plain = new Color(0xffedd1)
  const brightness = (c: Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b
  assert.ok(Math.abs(brightness(plain.clone().multiply(warmth)) / brightness(plain) - 1) < .02)
})

test('the solar disc aligns with the light casting shadows in every preset', () => {
  const dome = skyDome(new Texture(), hour), { sunlight } = hour
  const disc = dome.material.uniforms.toSun?.value
  assert.ok(disc instanceof Vector3)
  const scene = new Scene()
  const shadows = sunShadows(scene, 8192, sunlight)
  for (const mode of ['performance', 'balanced', 'high'] as const) {
    shadows.resize(mode)
    const light = scene.children.find(o => o.visible && (o instanceof DirectionalLight || o instanceof SunLight))
    assert.ok(light instanceof DirectionalLight || light instanceof SunLight)
    const direction = light.position.clone()
    if (light instanceof DirectionalLight) direction.sub(light.target.position)
    const hit = new Raycaster(new Vector3(), direction.normalize()).intersectObject(dome)[0]
    assert.ok(hit && hit.point.normalize().distanceTo(disc) < 1e-6)
  }
})

test('the shadows of a long map reach all of its ground', () => {
  const extent = { east: 168, south: 90, bottom: -7, top: 13, eaves: 9 }
  for (const sunlight of [{ x: -.671, y: .588, z: .452 }, { x: .2, y: .9, z: -.4 }]) {
    const scene = new Scene()
    sunShadows(scene, 8192, sunlight, undefined, extent)
    const sun = scene.children.find(o => o instanceof DirectionalLight)!
    scene.updateMatrixWorld(true)
    sun.shadow.updateMatrices(sun)
    const { camera } = sun.shadow
    for (const x of [0, extent.east]) for (const z of [0, extent.south]) for (const y of [extent.bottom, 6]) {
      const p = new Vector3(x, y, z).project(camera)
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1, `${p.toArray().map(v => v.toFixed(2))} at ${x}, ${y}, ${z}`)
    }
  }
})

const noCapture: ShadowRenderer = {
  getRenderTarget: () => null,
  setRenderTarget() {},
  clear() {},
  render() { assert.fail('Unexpected static shadow capture') },
}

test('the fixed sun keeps its capture across views but rebuilds after resizing, cascades or context loss', () => {
  const scene = new Scene()
  const shadows = sunShadows(scene, 8192, hour.sunlight)
  const sun = scene.children.find(light => light instanceof DirectionalLight)!
  const wall = new Mesh(undefined, new MeshStandardMaterial())
  const leaves = new Mesh(undefined, new MeshStandardMaterial({ alphaTest: .4 }))
  wall.static = wall.castShadow = true
  leaves.static = leaves.castShadow = true
  scene.add(wall, leaves)
  scene.updateMatrixWorld()
  const player = new PerspectiveCamera()
  let captures = 0
  let releases = 0
  const renderer: ShadowRenderer = {
    ...noCapture,
    setRenderTarget(target) {
      if (!target) return
      const raw = target.depthTexture
      assert.ok(raw && raw.compareFunction === null)
      raw.addEventListener('dispose', () => releases++)
    },
    render(_, camera) {
      assert.ok(wall.layers.test(camera.layers) && !leaves.layers.test(camera.layers))
      captures++
    },
  }

  for (const quality of ['performance', 'balanced'] as const) {
    shadows.resize(quality)
    shadows.beginFrame(renderer)
    const live = sun.shadow.map?.depthTexture
    assert.ok(live?.compareFunction && !wall.castShadow && leaves.castShadow)
    assert.equal(releases, captures - 1)

    shadows.resize(quality)
    shadows.beginFrame(noCapture)
    assert.equal(sun.shadow.map?.depthTexture, live)
  }

  assert.equal(captures, 2)
  shadows.resize('high')
  assert.ok(wall.castShadow && leaves.castShadow)
  assert.equal(releases, captures)
  shadows.resize('balanced')
  shadows.beginFrame(renderer)
  shadows.release()
  assert.equal(releases, captures)
  shadows.beginFrame(renderer)
  assert.equal(captures, 4)
})

test('shadow atlases fit the GPU and release their targets on switching or context loss', () => {
  for (const limit of [2048, 4096, 8192]) {
    const scene = new Scene()
    const shadows = sunShadows(scene, limit, hour.sunlight)
    const sun = scene.children.find(light => light instanceof DirectionalLight)
    const cascades = scene.children.find(light => light instanceof SunLight)
    assert.ok(sun && cascades)

    const sampler = shadows.resize('high')
    assert.notEqual(sun.visible, cascades.visible)
    assert.equal(cascades.visible, limit === 8192)
    assert.equal(sampler, cascades.visible ? BasicShadowMap : PCFShadowMap)
    const active = cascades.visible ? cascades : sun
    const shadow = active.shadow
    assert.ok(shadow.mapSize.x * shadow.getFrameExtents().x <= limit)
    const target = shadow.map = new WebGLRenderTarget()
    let disposals = 0
    target.addEventListener('dispose', () => disposals++)
    shadows.resize('high')
    assert.equal(disposals, 0)

    assert.equal(shadows.resize('performance'), PCFShadowMap)
    assert.ok(sun.visible && !cascades.visible)
    assert.equal(disposals, active === sun ? 0 : 1)
    shadows.release()
    assert.equal(disposals, 1)
    assert.equal(shadow.map, null)
  }
})

test('old saves retain controls and only malformed graphics or match settings reset', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const controls = { sound: false, sensitivity: 135 }
  const defaults = { ...controls, frameLimit: 0, pixelCap: 2_400_000, map: 'emberhalt', mode: 'demolition' }
  const normal = { allies: 'normal', enemies: 'normal' }
  const store = new Map([['signal-break.v1', JSON.stringify(controls)]])
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const warning = t.mock.method(console, 'warn', () => {})
  load()
  assert.deepEqual(profile, { ...defaults, quality: 'balanced', winsRequired: 3, difficulty: normal })
  assert.equal(storageWarning, undefined)

  profile.quality = 'high'
  profile.frameLimit = 90
  profile.pixelCap = 3_200_000
  profile.winsRequired = 13
  profile.difficulty = { allies: 'easy', enemies: 'hard' }
  profile.mode = 'tour'
  save()
  profile.quality = 'performance'
  profile.frameLimit = 0
  profile.pixelCap = 2_073_600
  profile.winsRequired = 1
  profile.difficulty = { allies: 'hard', enemies: 'easy' }
  profile.mode = 'demolition'
  load()
  assert.equal(profile.quality, 'high')
  assert.equal(profile.frameLimit, 90)
  assert.equal(profile.pixelCap, 3_200_000)
  assert.equal(profile.winsRequired, 13)
  assert.deepEqual(profile.difficulty, { allies: 'easy', enemies: 'hard' })
  assert.equal(profile.mode, 'tour')

  store.set('signal-break.v1', JSON.stringify({ ...controls, quality: 'toString', winsRequired: 7 }))
  load()
  assert.deepEqual(profile, { ...defaults, quality: 'balanced', winsRequired: 7, difficulty: normal })
  assert.equal(storageWarning, 'invalid')
  assert.equal(warning.mock.callCount(), 1)

  store.set('signal-break.v1', JSON.stringify({ ...controls, quality: 'balanced', pixelCap: -1, frameLimit: 60 }))
  load()
  assert.equal(profile.pixelCap, 2_400_000)
  assert.equal(profile.frameLimit, 60)
  assert.equal(storageWarning, 'invalid')

  for (const wrong of ['toString', 'nowhere', 1, null].flatMap(value => [{ map: value }, { mode: value }])) {
    store.set('signal-break.v1', JSON.stringify({ ...controls, quality: 'high', ...wrong }))
    load()
    assert.deepEqual(profile, { ...defaults, quality: 'high', winsRequired: 3, difficulty: normal })
    assert.equal(storageWarning, 'invalid')
  }

  for (const frameLimit of [30, -1, '60', null]) {
    store.set('signal-break.v1', JSON.stringify({ ...controls, quality: 'high', frameLimit }))
    load()
    assert.deepEqual(profile, { ...defaults, quality: 'high', winsRequired: 3, difficulty: normal })
    assert.equal(storageWarning, 'invalid')
  }

  for (const winsRequired of [0, 14, 2.5, '3', null]) {
    store.set('signal-break.v1', JSON.stringify({ ...controls, quality: 'high', winsRequired }))
    load()
    assert.deepEqual(profile, { ...defaults, quality: 'high', winsRequired: 3, difficulty: normal })
    assert.equal(storageWarning, 'invalid')
  }

  for (const [difficulty, expected] of [
    [{ allies: 'hard', enemies: 'toString' }, { ...normal, allies: 'hard' }],
    [{ allies: 1, enemies: 'easy' }, { ...normal, enemies: 'easy' }],
    [null, normal],
  ] as const) {
    store.set('signal-break.v1', JSON.stringify({ ...controls, quality: 'high', winsRequired: 7, difficulty }))
    load()
    assert.deepEqual(profile, { ...defaults, quality: 'high', winsRequired: 7, difficulty: expected })
    assert.equal(storageWarning, 'invalid')
  }
})

test('dust hangs only where the sun reaches and not at all with reduced motion', () => {
  const dust = motes(solids, streets, hour.sunlight, 4)
  const anchors = dust.points.geometry.getAttribute('position')
  assert.ok(anchors.count > 0)
  for (let i = 0; i < anchors.count; i++) {
    const at = new Vector3().fromBufferAttribute(anchors, i)
    assert.equal(trace(solids, at, hour.sunlight), undefined)
  }
  dust.resize(1080, 1)
  dust.animate(1, true)
  assert.equal(dust.points.visible, false)
  dust.animate(2, false)
  assert.ok(dust.points.visible)
})
