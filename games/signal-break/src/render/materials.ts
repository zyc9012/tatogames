import {
  CanvasTexture, CompressedTexture, EquirectangularReflectionMapping, LinearFilter, Mesh, MeshStandardMaterial, SRGBColorSpace,
  TextureLoader, type Group, type Texture, type WebGLRenderer,
} from 'three'
import { firearms } from '../simulation/firearm.ts'
import { packTexture } from './blocks.ts'

// Only the visible sky needs the full panorama. Prefiltering that same 4K
// image for rough surfaces also allocates two large floating-point cubes.
export function skyEnvironment(panorama: Texture<HTMLImageElement> | CompressedTexture) {
  let sky: Texture
  if (panorama instanceof CompressedTexture) {
    // PMREM samples level zero. Share the compressed bytes, not the 4K
    // texture's source or sampler, so the dome and water keep all levels.
    const level = panorama.mipmaps.find(mip => mip.width === 1024 && mip.height === 512)
    if (!level) throw new Error('Missing 1K sky mip')
    sky = new CompressedTexture([level], level.width, level.height, panorama.format, panorama.type)
    sky.minFilter = LinearFilter
    sky.needsUpdate = true
  } else {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 512
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(panorama.image, 0, 0, canvas.width, canvas.height)
    sky = new CanvasTexture(canvas)
  }
  sky.mapping = EquirectangularReflectionMapping
  sky.colorSpace = SRGBColorSpace
  return sky
}

// Broad colour maps take a quarter of the memory once the GPU has compressed
// them. The offline baker has no renderer yet and keeps plain images.
export function textureLoaders(renderer?: WebGLRenderer) {
  const textures = new TextureLoader()
  return {
    textures,
    async packed(url: string, flipY = true) {
      const texture = await textures.loadAsync(url)
      texture.colorSpace = SRGBColorSpace
      texture.flipY = flipY
      if (!renderer) return texture
      await texture.image.decode()
      return packTexture(renderer, texture)
    },
  }
}

// Bare steel and rubber share the brushed metal and the weave of the map.
export function finish(model: Group, brushed: Texture, weave: Texture) {
  model.traverse(piece => {
    if (!(piece instanceof Mesh) || !(piece.material instanceof MeshStandardMaterial)) return
    const material = piece.material
    if (material.transparent) return
    if (material.name === 'Knife') {
      if (!material.map || !material.roughnessMap) throw new Error('Missing knife surface map')
      material.map.anisotropy = material.roughnessMap.anisotropy = 8
      return
    }
    if (Object.hasOwn(firearms, material.name)) {
      for (const map of [material.map, material.normalMap, material.roughnessMap]) {
        if (!map) throw new Error(`Missing ${material.name} surface map`)
        map.anisotropy = 8
      }
      return
    }

    const rubber = material.name === 'Rubber'
    material.map = brushed
    material.bumpMap = rubber ? weave : brushed
    material.bumpScale = rubber ? .0013 : .00048
  })
}
