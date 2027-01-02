import {
  DataArrayTexture, DataTexture, NoColorSpace, RepeatWrapping, RGFormat, SRGBColorSpace, LinearFilter,
  LinearMipmapLinearFilter, type MeshStandardMaterial, type Texture,
} from 'three'

// Repeating textures stacked in one array, so that surfaces with different
// finishes can share a material and a draw.
interface Layers {
  colour: DataArrayTexture
  relief: DataArrayTexture
}

const size = 1024

function pixels(maps: readonly Texture[], channels: 2 | 4) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  const data = new Uint8Array(size * size * channels * maps.length)
  maps.forEach(({ image }, layer) => {
    // WebGL reads rows from the bottom.
    c.setTransform(1, 0, 0, -1, 0, size)
    c.drawImage(image as CanvasImageSource, 0, 0, size, size)
    const source = c.getImageData(0, 0, size, size).data
    const start = layer * size * size * channels
    if (channels === 4) data.set(source, start)
    else for (let i = 0; i < size * size; i++) {
      data[start + 2 * i] = source[4 * i]!
      data[start + 2 * i + 1] = source[4 * i + 1]!
    }
  })
  return data
}

function stack(maps: readonly Texture[], channels: 2 | 4) {
  const array = new DataArrayTexture(null, size, size, maps.length)
  // Three reads the pixels once per upload. Build them only then rather than
  // keep 96 MB for a context that may never be lost and restored.
  Object.defineProperty(array.image, 'data', { get: () => pixels(maps, channels) })
  if (channels === 2) array.format = RGFormat
  array.colorSpace = channels === 4 ? SRGBColorSpace : NoColorSpace
  array.wrapS = array.wrapT = RepeatWrapping
  array.minFilter = LinearMipmapLinearFilter
  array.magFilter = LinearFilter
  array.generateMipmaps = true
  array.anisotropy = 8
  array.needsUpdate = true
  return array
}

export function layerTextures(colours: readonly Texture[], reliefs: readonly Texture[]): Layers {
  return { colour: stack(colours, 4), relief: stack(reliefs, 2) }
}

// Three only defines texture coordinates and tangents for maps that exist.
const blank = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
blank.needsUpdate = true

// Later patches can change the normal here.
export const reliefDone = '/* relief */'

// Read both arrays at a layer given as a GLSL expression.
export function layered(material: MeshStandardMaterial, { colour, relief }: Layers, layer: string) {
  material.map = blank
  material.normalMap = blank
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => `${key}/layer ${layer}`
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    Object.assign(shader.uniforms, { colours: { value: colour }, reliefs: { value: relief } })
    shader.fragmentShader = 'uniform highp sampler2DArray colours, reliefs;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `diffuseColor *= texture(colours, vec3(vMapUv, ${layer}));`)
      .replace('#include <normal_fragment_maps>', `
        vec2 slant = (texture(reliefs, vec3(vNormalMapUv, ${layer})).rg * 2.0 - 1.0) * normalScale;
        normal = normalize(tbn * vec3(slant, sqrt(max(.05, 1.0 - dot(slant, slant)))));
        ${reliefDone}
      `)
  }
}
