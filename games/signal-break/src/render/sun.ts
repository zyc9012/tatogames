import {
  BackSide, BasicShadowMap, Color, DepthTexture, DirectionalLight, DoubleSide, FrontSide, LessEqualCompare, LinearFilter, Mesh,
  MeshDepthMaterial, MeshStandardMaterial, PCFShadowMap, RedFormat, RGBAFormat, WebGLRenderTarget, type Camera,
  type Data3DTexture, type DirectionalLightShadow, type Light, type Scene, type WebGLRenderer,
} from 'three'
import { SunLight } from 'three/addons/lights/SunLight.js'
import type { SunLightShadow } from 'three/addons/lights/SunLightShadow.js'
import { square, type Extent } from '../maps/extent.ts'
import type { Point } from '../maps/geometry.ts'
import { fullscreen } from './bloom.ts'
import type { Quality } from './quality.ts'
import { occludedLayer } from './visibility.ts'

export type ShadowRenderer = Pick<WebGLRenderer, 'getRenderTarget' | 'setRenderTarget' | 'clear' | 'render'>

// Layer 2 isolates the fixed sun from the colour views and the blast's layer 1.
const sunLayer = 2

// Three creates the target before fitting the shadow camera, then allocates
// its GL storage on first bind. Only depth is sampled for Basic and PCF.
export function depthOnlyShadow(shadow: DirectionalLightShadow | SunLightShadow) {
  const fit = shadow.updateMatrices.bind(shadow)
  shadow.updateMatrices = (light: Light, camera?: Camera) => {
    const target = shadow.map
    if (target?.depthTexture && target.texture.format === RGBAFormat) target.texture.format = RedFormat
    fit(light, camera)
  }
}

export function sunCache(scene: Scene, sun: DirectionalLight) {
  const { shadow } = sun
  const { camera } = shadow
  const fixed = new Map<Mesh, MeshStandardMaterial>()
  const solid = new MeshDepthMaterial({ side: BackSide, colorWrite: false })
  const cloth = new MeshDepthMaterial({ side: DoubleSide, colorWrite: false })
  const landscape: { value: DepthTexture | null } = { value: null }

  // Three clears the shadow target every frame. Seed it in the shadow pass
  // itself so the usual depth test combines the level and all live casters.
  const { mesh: restore } = fullscreen({ landscape }, `
    uniform highp sampler2D landscape;
    void main() {
      gl_FragDepth = texelFetch(landscape, ivec2(gl_FragCoord.xy), 0).r;
    }`)
  restore.material.colorWrite = false
  restore.material.depthTest = restore.material.depthWrite = true
  restore.material.shadowSide = FrontSide
  restore.customDepthMaterial = restore.material
  restore.layers.set(sunLayer)
  restore.castShadow = true
  restore.visible = false
  sun.add(restore)
  // Include the light in the capture so Three switches back from High's raw
  // samplers to PCF before we hand it the live target.
  sun.layers.enable(sunLayer)
  camera.layers.enable(sunLayer)

  function release() {
    restore.visible = false
    for (const object of fixed.keys()) object.castShadow = true
    fixed.clear()
    landscape.value?.dispose()
    landscape.value = null
    shadow.map?.dispose()
    shadow.map = null
  }

  function prepare(renderer: ShadowRenderer) {
    const size = shadow.mapSize.x
    if (landscape.value?.image.width === size) return
    release()

    const raw = new DepthTexture(size, size)
    const target = new WebGLRenderTarget(size, size, { format: RedFormat, depthTexture: raw })
    const previous = renderer.getRenderTarget()
    const mask = camera.layers.mask
    shadow.needsUpdate = false
    shadow.updateMatrices(sun)
    camera.layers.set(sunLayer)
    try {
      // Match Three's back-face shadows, including two-sided canvas covers.
      // Cutouts and custom casters keep their native depth materials.
      scene.traverseVisible(object => {
        if (!(object instanceof Mesh) || !object.static || !object.castShadow) return
        const surface = object.material
        if (!(surface instanceof MeshStandardMaterial) || !surface.visible || surface.transparent || surface.wireframe ||
          surface.side === BackSide || surface.shadowSide !== null || surface.alphaTest || surface.alphaToCoverage ||
          surface.displacementMap || object.customDepthMaterial) return
        fixed.set(object, surface)
        object.material = surface.side === DoubleSide ? cloth : solid
        object.layers.enable(sunLayer)
      })
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, camera)
      shadow.map = target
    } finally {
      camera.layers.mask = mask
      for (const [object, surface] of fixed) {
        object.layers.disable(sunLayer)
        object.material = surface
      }
      renderer.setRenderTarget(previous)
      if (!shadow.map) target.dispose()
    }

    // Retain just the raw depth. Reuse the R8 colour attachment and framebuffer
    // with a fresh comparison texture for Three's hardware PCF sampler.
    const live = new DepthTexture(size, size)
    live.compareFunction = LessEqualCompare
    live.minFilter = live.magFilter = LinearFilter
    target.depthTexture = live
    landscape.value = raw
    for (const object of fixed.keys()) object.castShadow = false
    restore.visible = true
  }

  return { prepare, release }
}

// The sun of a clear day. Smoke, dust and the held gun were coloured for it.
const plainSun = { color: 0xffedd1, strength: 3.8 }

// Half the width and height of the ground as the sun sees it. A square fits
// into the same box from every side. A long map gets the closest one, since
// each texel of its shadows covers more ground.
function outlook({ east, south }: Extent, { x, y, z }: Point) {
  if (east === south) return [76, 76] as const
  const level = Math.hypot(x, z)
  const across = (east * Math.abs(z) + south * Math.abs(x)) / 2 / level
  const along = (east * Math.abs(x) + south * Math.abs(z)) / 2 / level
  return [across + 1, along * y / Math.hypot(level, y) + 9] as const
}

// The cached and the cascaded sun share one direction, which points from the
// level towards the light. Both boxes cover all of its ground.
export function sunShadows(scene: Scene, limit: number, sunlight: Point, { color, strength } = plainSun, extent = square) {
  const sun = new DirectionalLight(color, strength)
  sun.target.position.set(extent.east / 2, 1, extent.south / 2)
  sun.position.copy(sun.target.position).addScaledVector(sunlight, 100)
  sun.castShadow = true
  sun.shadow.camera.layers.enable(occludedLayer)
  const [across, along] = outlook(extent, sunlight)
  Object.assign(sun.shadow.camera, { left: -across, right: across, top: along, bottom: -along, near: 15, far: 242 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = .034
  sun.shadow.bias = -.00009
  sun.shadow.radius = 1.55
  const fixed = sunCache(scene, sun)

  const cascades = new SunLight(sun.color, sun.intensity)
  cascades.position.copy(sunlight)
  cascades.castShadow = true
  cascades.shadow.camera.layers.enable(occludedLayer)
  cascades.shadow.mapSize.setScalar(3072)
  cascades.shadow.camera.far = 78
  cascades.shadow.normalBias = .013
  cascades.shadow.bias = -.000055
  // Three reserves this many texels along both cascade edges.
  cascades.shadow.radius = 3.5
  scene.add(sun, sun.target, cascades)

  depthOnlyShadow(cascades.shadow)

  function releaseCascades() {
    cascades.shadow.map?.dispose()
    cascades.shadow.map = null
  }

  const plain = new Color(plainSun.color).multiplyScalar(plainSun.strength)
  const { r, g, b } = sun.color
  return {
    // Multiply colours made for the plain sun by this.
    warmth: new Color(r * strength / plain.r, g * strength / plain.g, b * strength / plain.b),
    nearSun: cascades.shadow,
    beginFrame(renderer: ShadowRenderer) {
      const shadow = cascades.visible ? cascades.shadow : sun.shadow
      shadow.autoUpdate = false
      if (sun.visible) fixed.prepare(renderer)
      shadow.needsUpdate = true
    },
    resize(quality: Quality) {
      // The two texel-snapped cascades sit side by side in one atlas.
      cascades.visible = quality === 'high' && limit >= 2 * cascades.shadow.mapSize.x
      sun.visible = !cascades.visible
      sun.shadow.mapSize.setScalar(Math.min(limit, quality === 'performance' ? 2048 : 4096))
      if (sun.visible) releaseCascades()
      else fixed.release()
      // The high-quality blocker search needs raw depths, not comparisons.
      return cascades.visible ? BasicShadowMap : PCFShadowMap
    },
    release() {
      fixed.release()
      releaseCascades()
    },
  }
}

// What the effects, smoke and held gear need to know about a map's light.
export type Daylight = ReturnType<typeof sunShadows> & { sunlight: Point, probes: Data3DTexture | undefined }
