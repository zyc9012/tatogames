import {
  CompressedTexture, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry,
  RGBA_BPTC_Format, RGBAIntegerFormat, ShaderMaterial, SRGBColorSpace, UnsignedIntType, WebGLRenderTarget,
  type Texture, type WebGLRenderer,
} from 'three'

// Turns 4 x 4 texels into one block of BC7. Its mode 6 stores two ends of a
// line through colour space, 7 bits per channel with a shared eighth one, and
// 16 steps between them.
const encoder = `
  precision highp float;
  precision highp int;
  uniform highp sampler2D image;
  uniform bool srgb;
  uniform int level;
  uniform ivec2 size;
  out highp uvec4 block;
  vec4 texel[16];

  // The line along which the colours of the block spread the most.
  void fit(out vec4 low, out vec4 high) {
    vec4 mean = vec4(0.0);
    for (int i = 0; i < 16; i++) mean += texel[i] / 16.0;
    mat4 spread = mat4(0.0);
    for (int i = 0; i < 16; i++) spread += outerProduct(texel[i] - mean, texel[i] - mean);
    vec4 axis = spread[0];
    float widest = spread[0].x;
    if (spread[1].y > widest) { widest = spread[1].y; axis = spread[1]; }
    if (spread[2].z > widest) { widest = spread[2].z; axis = spread[2]; }
    if (spread[3].w > widest) axis = spread[3];
    for (int i = 0; i < 4; i++) axis = spread * (axis / max(1e-6, length(axis)));
    axis = dot(axis, axis) > 1e-9 ? normalize(axis) : vec4(.5);
    float from = 1e9, to = -1e9;
    for (int i = 0; i < 16; i++) {
      float t = dot(texel[i] - mean, axis);
      from = min(from, t);
      to = max(to, t);
    }
    low = mean + from * axis;
    high = mean + to * axis;
  }

  float along(vec4 c, vec4 low, vec4 high) {
    vec4 d = high - low;
    return floor(clamp(dot(c - low, d) / max(1e-6, dot(d, d)), 0.0, 1.0) * 15.0 + .5);
  }

  // Move both ends to where they suit the steps that the texels chose.
  void refine(inout vec4 low, inout vec4 high) {
    float aa = 0.0, ab = 0.0, bb = 0.0;
    vec4 x = vec4(0.0), y = vec4(0.0);
    for (int i = 0; i < 16; i++) {
      float t = along(texel[i], low, high) / 15.0;
      aa += (1.0 - t) * (1.0 - t);
      ab += t * (1.0 - t);
      bb += t * t;
      x += (1.0 - t) * texel[i];
      y += t * texel[i];
    }
    float det = aa * bb - ab * ab;
    if (det < .01) return;
    low = clamp((bb * x - ab * y) / det, 0.0, 255.0);
    high = clamp((aa * y - ab * x) / det, 0.0, 255.0);
  }

  // All channels of an end share their lowest bit. Let the colour choose it,
  // since nobody can tell an opacity of 254 from 255.
  vec4 rounded(vec4 c) {
    vec4 even = 2.0 * clamp(floor(c / 2.0 + .5), 0.0, 127.0), odd = 2.0 * clamp(floor(c / 2.0), 0.0, 127.0) + 1.0;
    return distance(even.rgb, c.rgb) <= distance(odd.rgb, c.rgb) ? even : odd;
  }

  void main() {
    for (int i = 0; i < 16; i++) {
      vec4 c = texelFetch(image, min(ivec2(gl_FragCoord.xy) * 4 + ivec2(i & 3, i >> 2), size - 1), level);
      if (srgb) c.rgb = mix(12.92 * c.rgb, 1.055 * pow(max(c.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - .055, step(.0031308, c.rgb));
      texel[i] = 255.0 * c;
    }
    vec4 low, high;
    fit(low, high);
    refine(low, high);
    refine(low, high);

    vec4 p = rounded(low), q = rounded(high);

    // The first step is stored without its highest bit. In the middle of the
    // line both 7 and 8 are right.
    if (along(texel[0], p, q) > 7.0) {
      vec4 other = p;
      p = q;
      q = other;
    }
    float first = min(7.0, along(texel[0], p, q));
    uvec4 a = uvec4(p) >> 1, b = uvec4(q) >> 1;
    block = uvec4(64u | a.r << 7 | b.r << 14 | a.g << 21 | b.g << 28,
      b.g >> 4 | a.b << 3 | b.b << 10 | a.a << 17 | b.a << 24 | uint(p) << 31, (uint(q) & 1u) | uint(first) << 1, 0u);
    for (int i = 1; i < 8; i++) block.z |= uint(along(texel[i], p, q)) << (4 * i);
    for (int i = 8; i < 16; i++) block.w |= uint(along(texel[i], p, q)) << (4 * i - 32);
  }
`

// Files in a GPU format are many times larger than ordinary images. Load the
// image instead and let the GPU compress it once, to a quarter of the memory.
// The image comes back as it is where that is not possible.
export function packTexture<T extends Texture<HTMLImageElement>>(renderer: WebGLRenderer, source: T): T | CompressedTexture {
  const { width, height } = source.image
  const suitable = width % 4 === 0 && height % 4 === 0 && Math.max(width, height) <= renderer.capabilities.maxTextureSize
  if (!suitable || !renderer.extensions.has('EXT_texture_compression_bptc')) return source

  const material = new ShaderMaterial({
    glslVersion: GLSL3, blending: NoBlending, depthTest: false, depthWrite: false,
    uniforms: {
      image: { value: source }, srgb: { value: source.colorSpace === SRGBColorSpace }, level: { value: 0 }, size: { value: [width, height] },
    },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: encoder,
  })
  const screen = new Mesh(new PlaneGeometry(2, 2), material)
  screen.frustumCulled = false
  const camera = new OrthographicCamera()
  const target = new WebGLRenderTarget(width / 4, height / 4, {
    format: RGBAIntegerFormat, internalFormat: 'RGBA32UI', type: UnsignedIntType, minFilter: NearestFilter, magFilter: NearestFilter,
    depthBuffer: false,
  })

  const levels = 1 + Math.floor(Math.log2(Math.max(width, height)))
  const mipmaps = Array.from({ length: levels }, (_, level) => {
    const [w, h] = [Math.max(1, width >> level), Math.max(1, height >> level)]
    const [columns, rows] = [Math.ceil(w / 4), Math.ceil(h / 4)]
    material.uniforms['level']!.value = level
    material.uniforms['size']!.value = [w, h]
    target.viewport.set(0, 0, columns, rows)
    renderer.setRenderTarget(target)
    renderer.render(screen, camera)
    const blocks = new Uint32Array(4 * columns * rows)
    renderer.readRenderTargetPixels(target, 0, 0, columns, rows, blocks)
    return { data: new Uint8Array(blocks.buffer), width: w, height: h }
  })
  renderer.setRenderTarget(null)
  target.dispose()
  material.dispose()
  screen.geometry.dispose()
  source.dispose()
  // Every block names its mode in the first seven bits. A driver that failed
  // or a lost context leaves zeros.
  if (mipmaps.some(({ data }) => (data[0]! & 127) !== 64)) return source

  const packed = new CompressedTexture(mipmaps, width, height, RGBA_BPTC_Format)
  packed.colorSpace = source.colorSpace
  packed.minFilter = LinearMipmapLinearFilter
  packed.magFilter = LinearFilter
  packed.needsUpdate = true
  return packed
}
