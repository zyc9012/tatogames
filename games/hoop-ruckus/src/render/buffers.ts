import { HalfFloatType, RGBAFormat, RGBFormat, UnsignedInt101111Type, WebGLRenderTarget, type RenderTargetOptions, type WebGLRenderer } from 'three'

// A picture that can hold light brighter than white. Packed into 32 bits a pixel it takes half
// the time to move around, but a few devices can only draw to the bigger kind, or not smooth
// the edges in this one.
export function bright(renderer: WebGLRenderer, options: RenderTargetOptions = {}) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const packed = renderer.extensions.has('EXT_color_buffer_float')
    && ((gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES) as Int32Array | null)?.[0] ?? 0) >= 4
  return new WebGLRenderTarget(1, 1, {
    format: packed ? RGBFormat : RGBAFormat, type: packed ? UnsignedInt101111Type : HalfFloatType, depthBuffer: false, ...options,
  })
}

// Packed colors come in coarse steps, blue most of all, which would show as bands across a
// smooth sky. Noise as big as one step hides them.
export const grain = `
  vec3 grain(vec3 color) {
    vec3 notch = exp2(floor(log2(max(color, vec3(1e-4))))) * vec3(0.015625, 0.015625, 0.03125);
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    return color + notch * fract(noise + vec3(0.0, 0.33, 0.67));
  }`
