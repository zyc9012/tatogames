export const presets = {
  performance: { pixels: 1_440_000, contactScale: 0, handShadow: 0, motes: 0, fragments: 4, casingLife: 1.6 },
  balanced: { pixels: 2_400_000, contactScale: .375, handShadow: 1024, motes: .5, fragments: 6, casingLife: 2.8 },
  high: { pixels: 5_760_000, contactScale: .75, handShadow: 1536, motes: 1, fragments: 8, casingLife: 4 },
} as const

export type Quality = keyof typeof presets
export const pixelCaps = [2_073_600, presets.balanced.pixels, 3_200_000] as const
export type PixelCap = typeof pixelCaps[number]

export function isQuality(value: unknown): value is Quality {
  return typeof value === 'string' && Object.hasOwn(presets, value)
}

export function isPixelCap(value: unknown): value is PixelCap {
  return pixelCaps.some(cap => cap === value)
}

// Color and depth must have the same sample count. Some drivers only
// advertise 4x and silently round smaller requests up.
export function hdrSamples(gl: WebGL2RenderingContext) {
  if (!gl.getExtension('EXT_color_buffer_float')) return 0
  const color: Int32Array | null = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
  const depth: Int32Array | null = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES)
  if (!color?.includes(4) || !depth?.includes(4)) return 0
  return color.includes(2) && depth.includes(2) ? 2 : 4
}

export function gameDisplay(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false })
  if (!gl || hdrSamples(gl)) return { canvas, gl }

  // Default framebuffer MSAA is immutable. Only the non-HDR fallback
  // draws geometry directly to it. Choose it before wiring up input.
  const direct = canvas.cloneNode()
  if (!(direct instanceof HTMLCanvasElement)) throw new Error('Invalid Signal Break canvas')
  const context = direct.getContext('webgl2', { alpha: false, antialias: true })
  if (!context) {
    console.warn('Could not enable canvas antialiasing for Signal Break.')
    return { canvas, gl }
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  canvas.replaceWith(direct)
  return { canvas: direct, gl: context }
}

// Supersample fine geometry on 1x displays. An ultrawide buffer can
// exceed the GPU's per-axis limit even when it fits the pixel budget.
export function renderScale(quality: Quality, width: number, height: number, density: number, maxSide: number,
  pixelCap: PixelCap = presets.balanced.pixels) {
  const ratio = quality === 'high' ? Math.max(1.25, density) : density
  const pixels = quality === 'balanced' ? pixelCap : presets[quality].pixels
  const budget = Math.sqrt(pixels / (width * height))
  return Math.min(ratio, 2, budget, maxSide / Math.max(width, height))
}
