import {
  BufferGeometry, Float32BufferAttribute, Mesh, OrthographicCamera, RGBFormat, ShaderMaterial, UnsignedInt101111Type,
  Vector2, WebGLRenderTarget, type IUniform, type WebGLRenderer,
} from 'three'
import type { Weapon } from './actors.ts'

// Three keys programs by geometry attributes as well as material. Compile
// and draw the same oversized triangle, including on the optional smoke pass.
const screen = new BufferGeometry()
screen.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

export function fullscreen(uniforms: Record<string, IUniform>, fragmentShader: string) {
  const mesh = new Mesh(screen, new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = position.xy * .5 + .5;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader,
  }))
  mesh.frustumCulled = false
  return {
    mesh,
    prepare(renderer: WebGLRenderer) { renderer.compile(mesh, camera) },
    render(renderer: WebGLRenderer) { renderer.render(mesh, camera) },
  }
}

// The view model has independent depth and premultiplied coverage. Combine
// it after world AO and smoke, but before extracting highlights or tone mapping.
const layers = `
  varying vec2 coord;
  uniform sampler2D background, foreground;
  uniform float foregroundTop;
  vec4 sceneColor(vec2 uv) {
    vec4 rig = uv.y < foregroundTop ? texture2D(foreground, uv) : vec4(0.0);
    return vec4(rig.rgb + (1.0 - rig.a) * texture2D(background, uv).rgb, rig.a);
  }
`

function packedTarget() {
  // R11G11B10F stores positive radiance in four bytes; only the reused
  // multisampled target needs an alpha channel for foreground coverage.
  return new WebGLRenderTarget(1, 1, {
    format: RGBFormat, type: UnsignedInt101111Type, depthBuffer: false,
  })
}

export function highlights(color: WebGLRenderTarget) {
  const world = packedTarget()
  const bright = packedTarget()
  const halo = packedTarget()
  const foregroundTop = { value: 0 }
  const pixel = new Vector2()
  const inputs = { background: { value: world.texture }, foreground: { value: color.texture }, foregroundTop }

  const extract = fullscreen({ ...inputs, pixel: { value: pixel } }, `
    ${layers}
    uniform vec2 pixel;
    vec3 excess(vec2 uv) {
      vec3 light = sceneColor(uv).rgb;
      float y = luminance(light);
      float energy = smoothstep(1.35, 2.4, y) * clamp(y - 1.35, 0.0, 4.0);
      return light * (energy / max(1.35, y));
    }
    void main() {
      vec2 d = pixel * .25;
      vec2 e = vec2(d.x, -d.y);
      gl_FragColor = vec4(.25 * (excess(coord + d) + excess(coord - d) + excess(coord + e) + excess(coord - e)), 1.0);
    }`)

  // Filter an 8x8 neighbourhood in 16 bilinear taps. Symmetric weights
  // keep a moving glint bright on both even and odd source texels.
  const blur = fullscreen({ source: { value: bright.texture }, pixel: { value: pixel } }, `
    varying vec2 coord;
    uniform sampler2D source;
    uniform vec2 pixel;
    vec3 corners(vec2 d) {
      vec2 e = vec2(d.x, -d.y);
      return texture2D(source, coord + d).rgb + texture2D(source, coord - d).rgb
           + texture2D(source, coord + e).rgb + texture2D(source, coord - e).rgb;
    }
    void main() {
      vec2 d = .9375 * pixel;
      vec3 light = 4.0 * corners(d) + 2.0 * (corners(d * vec2(1, 3)) + corners(d * vec2(3, 1)))
                 + corners(3.0 * d);
      gl_FragColor = vec4(light / 36.0, 1.0);
    }`)

  const finish = fullscreen({ ...inputs, halo: { value: halo.texture } }, `
    ${layers}
    uniform sampler2D halo;
    void main() {
      vec4 scene = sceneColor(coord);
      vec3 glow = texture2D(halo, coord).rgb * (.066 * (1.0 - .85 * scene.a));
      gl_FragColor = vec4(scene.rgb + glow, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`)

  return {
    world,
    resize(width: number, height: number) {
      world.setSize(width, height)
      bright.setSize(Math.ceil(width / 4), Math.ceil(height / 4))
      halo.setSize(Math.ceil(width / 8), Math.ceil(height / 8))
      pixel.set(1 / bright.width, 1 / bright.height)
    },
    release() {
      world.dispose()
      bright.dispose()
      halo.dispose()
    },
    draw(renderer: WebGLRenderer, weapon?: Weapon) {
      foregroundTop.value = 0
      if (weapon) {
        // Scissor the clear, draw and MSAA resolve alike. Leave a clear row
        // above the last bilinear tap: the rest still contains the world.
        const rows = weapon.layerHeight(color.height)
        color.scissor.set(0, 0, color.width, rows)
        color.scissorTest = rows < color.height
        foregroundTop.value = color.scissorTest ? (rows - 1) / color.height : 1
        renderer.setRenderTarget(color)
        const alpha = renderer.getClearAlpha()
        const resolveDepth = color.resolveDepthBuffer
        renderer.setClearAlpha(0)
        color.resolveDepthBuffer = false
        try {
          renderer.clear()
          renderer.render(weapon.scene, weapon.camera)
        } finally {
          color.scissorTest = false
          color.resolveDepthBuffer = resolveDepth
          renderer.setClearAlpha(alpha)
        }
      }

      renderer.setRenderTarget(bright)
      extract.render(renderer)
      renderer.setRenderTarget(halo)
      blur.render(renderer)
      renderer.setRenderTarget(null)
      finish.render(renderer)
    },
  }
}
