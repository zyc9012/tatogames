import {
  DepthTexture, DoubleSide, HalfFloatType, Matrix4, MeshNormalMaterial, NearestFilter, RedFormat, ShaderMaterial, UnsignedIntType, Vector2, Vector3,
  WebGLRenderTarget, type DirectionalLight, type Material, type Mesh, type Object3D, type OrthographicCamera, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

import { veiled } from './surface.ts'

// Meshes that move their own vertices, and the material that draws them the same way in this pass.
export const shapes = new WeakMap<Object3D, Material>()

const plain = new MeshNormalMaterial({ side: DoubleSide })
const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

// Spreads `count` points evenly over a disc.
const disc = `
  vec2 disc(int i, int count, float spin) {
    float angle = float(i) * 2.39996 + spin * 6.28318;
    return sqrt((float(i) + 0.5) / float(count)) * vec2(cos(angle), sin(angle));
  }`

const shade = `
  varying vec2 vUv;
  uniform sampler2D depthMap, normalMap, blockers;
  uniform sampler2DShadow sunMap;
  uniform mat4 unproject, toSun;
  uniform vec3 sunWay, sunBox;
  uniform vec2 size, sunDepth;
  uniform float focal;
  ${disc}

  vec3 at(vec2 uv) {
    vec4 point = unproject * vec4(vec3(uv, textureLod(depthMap, uv, 0.0).r) * 2.0 - 1.0, 1.0);
    return point.xyz / point.w;
  }

  // Looks both ways along a few lines across the screen for the highest thing on the horizon,
  // and adds up how much sky is left between. (Ground truth ambient occlusion, Jimenez 2016.)
  float openness(vec3 here, vec3 normal, float spin, float jitter) {
    vec3 eye = normalize(-here);
    float reach = min(radius * focal / -here.z, 0.22 * size.y);
    float open = 0.0;

    for (int i = 0; i < lines; i++) {
      float angle = (float(i) + spin) * 3.14159 / float(lines);
      vec3 way = vec3(cos(angle), sin(angle), 0.0);
      vec3 across = way - dot(way, eye) * eye;
      vec3 axis = normalize(cross(way, eye));
      vec3 flat_ = normal - axis * dot(normal, axis);
      float share = length(flat_);
      float cosTilt = clamp(dot(flat_, eye) / max(share, 1e-4), -1.0, 1.0);
      float tilt = sign(dot(across, flat_)) * acos(cosTilt);

      for (int side = -1; side <= 1; side += 2) {
        float turn = float(side);
        float lowest = cos(tilt + turn * 1.5708);
        float highest = lowest;
        for (int k = 0; k < steps; k++) {
          float far = (float(k) + jitter) / float(steps);
          vec3 other = at(vUv + turn * way.xy * (reach * far * far + 1.2) / size) - here;
          float gap = length(other);
          highest = max(highest, mix(lowest, dot(other / gap, eye), clamp(2.2 - 2.2 * gap / radius, 0.0, 1.0)));
        }
        float horizon = tilt + clamp(turn * acos(clamp(highest, -1.0, 1.0)) - tilt, -1.5708, 1.5708);
        open += share * 0.25 * (cosTilt + 2.0 * horizon * sin(tilt) - cos(2.0 * horizon - tilt));
      }
    }
    return clamp(open / float(lines), 0.0, 1.0);
  }

  // Shadows are sharp where they touch what casts them and softer further away. First finds
  // how far off the things in the way are, then blurs by that much.
  float sunlight(vec3 here, vec3 normal, float spin) {
    float facing = dot(normal, sunWay);
    if (facing <= 0.0) return -1.0;
    vec3 spot = (toSun * vec4(here + normal * 0.025, 1.0)).xyz;
    vec3 lie = mat3(toSun) * normal;
    // How fast this surface itself gets deeper as the disc spreads over it.
    vec2 slope = clamp(lie.xy / max(lie.z, 0.12), -5.0, 5.0);
    vec2 centre = spot.xy / sunBox.xy + 0.5;
    float depth = (-spot.z - sunDepth.x) / sunDepth.y;
    if (any(greaterThan(abs(centre - 0.5), vec2(0.5))) || depth > 1.0) return 1.0;

    float sum = 0.0, found = 0.0;
    for (int i = 0; i < seekers; i++) {
      vec2 offset = disc(i, seekers, spin) * widest;
      float mine = depth + (dot(offset, slope) - 0.03) / sunDepth.y;
      float other = textureLod(blockers, centre + offset / sunBox.xy, 0.0).r;
      if (other < mine) { sum += mine - other; found += 1.0; }
    }
    if (found == 0.0) return 1.0;

    float blur = clamp(sum / found * sunDepth.y * softness, 0.012, widest);
    float open = 0.0;
    for (int i = 0; i < rays; i++) {
      vec2 offset = disc(i, rays, spin + 0.37) * blur;
      open += textureLod(sunMap, vec3(centre + offset / sunBox.xy, depth + (dot(offset, slope) - 0.012) / sunDepth.y), 0.0);
    }
    return open / float(rays);
  }

  void main() {
    vec3 here = at(vUv);
    // Nothing shades the sky.
    if (here.z < -90.0) { gl_FragColor = vec4(1.0, -1.0, -here.z, 1.0); return; }
    vec3 normal = normalize(textureLod(normalMap, vUv, 0.0).xyz * 2.0 - 1.0);

    // Sixteen different turns, laid out four by four, which the blur then averages away.
    ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
    float spin = float((cell.x * 5 + cell.y * 9 + (cell.x ^ cell.y) * 6) & 15) / 16.0;
    float jitter = float((cell.x * 7 + cell.y * 4 + 3) & 15) / 16.0;
    gl_FragColor = vec4(openness(here, normal, spin, 0.1 + 0.9 * jitter), sunlight(here, normal, spin), -here.z, 1.0);
  }`

const smooth_ = `
  varying vec2 vUv;
  uniform sampler2D rough, normalMap;
  void main() {
    ivec2 here = ivec2(gl_FragCoord.xy), most = textureSize(rough, 0) - 1;
    vec4 mine = texelFetch(rough, here, 0);
    vec3 normal = texelFetch(normalMap, here, 0).xyz * 2.0 - 1.0;
    vec2 sum = vec2(0.0), weight = vec2(1e-5);
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      ivec2 there = clamp(here + ivec2(x, y), ivec2(0), most);
      vec4 other = texelFetch(rough, there, 0);
      float gap = (other.z - mine.z) / (0.01 * mine.z);
      float facing = max(0.0, dot(normal, texelFetch(normalMap, there, 0).xyz * 2.0 - 1.0));
      // Half weights at the rim make this exactly one turn of the four by four pattern.
      float share = (abs(x) == 2 ? 0.5 : 1.0) * (abs(y) == 2 ? 0.5 : 1.0) * facing * facing / (1.0 + gap * gap);
      vec2 counts = vec2(share, other.y < 0.0 ? 0.0 : share);
      sum += other.xy * counts;
      weight += counts;
    }
    gl_FragColor = vec4(sum.x / weight.x, mine.y < 0.0 ? -1.0 : sum.y / weight.y, mine.z, 1.0);
  }`

const target = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false })

// Works out the shade for every pixel before anything is painted: how much of its surroundings
// each point can see, and how much of the sun. Doing it once, on a coarser grid, costs far less
// than doing it in every material, and can be blurred smooth.
export class Veil {
  private shape = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1, UnsignedIntType), minFilter: NearestFilter, magFilter: NearestFilter })
  // The sun's shadow map can only be compared against. This copy can be read.
  private blockers: WebGLRenderTarget | null = null
  private rough = target()
  private fine = target()

  private shade = new FullScreenQuad(new ShaderMaterial({
    defines: { radius: '0.9', lines: 2, steps: 5, seekers: 12, rays: 14, widest: '0.3', softness: '0.024' },
    uniforms: {
      depthMap: { value: this.shape.depthTexture }, normalMap: { value: this.shape.texture }, blockers: { value: null }, sunMap: { value: null },
      unproject: { value: new Matrix4() }, toSun: { value: new Matrix4() }, sunWay: { value: new Vector3() }, sunBox: { value: new Vector3() },
      size: { value: new Vector2() }, sunDepth: { value: new Vector2() }, focal: { value: 1 },
    },
    vertexShader, fragmentShader: shade, depthTest: false, depthWrite: false,
  }))
  private smooth = new FullScreenQuad(new ShaderMaterial({
    uniforms: { rough: { value: this.rough.texture }, normalMap: { value: this.shape.texture } },
    vertexShader, fragmentShader: smooth_, depthTest: false, depthWrite: false,
  }))

  resize(width: number, height: number) {
    for (const each of [this.shape, this.rough, this.fine]) each.setSize(width, height)
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, sun: DirectionalLight, pixels: Vector2) {
    this.outline(renderer, scene, camera)

    const { map } = sun.shadow
    if (!map?.depthTexture) return
    const span = map.width
    if (this.blockers?.width !== span) {
      this.blockers?.dispose()
      this.blockers = new WebGLRenderTarget(span, map.height, { format: RedFormat, depthTexture: new DepthTexture(span, map.height, map.depthTexture.type), minFilter: NearestFilter, magFilter: NearestFilter })
    }
    // Does nothing once it is on the graphics card, which it no longer is after a lost context.
    renderer.initRenderTarget(this.blockers)
    renderer.copyTextureToTexture(map.depthTexture, this.blockers.depthTexture!)

    const { width, height } = this.shape
    const eye = sun.shadow.camera as OrthographicCamera
    const { uniforms } = this.shade.material as ShaderMaterial
    uniforms.blockers!.value = this.blockers.depthTexture
    uniforms.sunMap!.value = map.depthTexture
    uniforms.unproject!.value.copy(camera.projectionMatrixInverse)
    uniforms.toSun!.value.multiplyMatrices(eye.matrixWorldInverse, camera.matrixWorld)
    uniforms.sunWay!.value.copy(sun.position).sub(sun.target.position).transformDirection(camera.matrixWorldInverse)
    uniforms.sunBox!.value.set(eye.right - eye.left, eye.top - eye.bottom, 0)
    uniforms.sunDepth!.value.set(eye.near, eye.far - eye.near)
    uniforms.size!.value.set(width, height)
    uniforms.focal!.value = camera.projectionMatrix.elements[5]! * height / 2

    renderer.setRenderTarget(this.rough)
    this.shade.render(renderer)
    renderer.setRenderTarget(this.fine)
    this.smooth.render(renderer)

    veiled.veil.value = this.fine.texture
    veiled.veilScale.value.set(width / pixels.x, height / pixels.y)
  }

  // Draws which way everything solid faces, and how far off it is.
  private outline(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const own: [Mesh, Material | Material[]][] = []
    scene.traverseVisible(item => {
      const { material, castShadow } = item as Mesh
      if (!material || Array.isArray(material)) return
      // Glows, puddles and glass sit on a layer of their own, which this pass leaves out.
      item.layers.set(material.transparent && !castShadow ? 1 : 0)
      const shape = shapes.get(item)
      if (shape) own.push([item as Mesh, material])
      if (shape) (item as Mesh).material = shape
    })

    const { overrideMaterial } = scene
    scene.overrideMaterial = plain
    camera.layers.set(0)
    renderer.setRenderTarget(this.shape)
    renderer.render(scene, camera)
    camera.layers.enable(1)
    scene.overrideMaterial = overrideMaterial
    for (const [mesh, material] of own) mesh.material = material
  }

  dispose() {
    for (const each of [this.shape, this.rough, this.fine, this.blockers]) {
      each?.depthTexture?.dispose()
      each?.dispose()
    }
    for (const pass of [this.shade, this.smooth]) {
      pass.material.dispose()
      pass.dispose()
    }
    veiled.veil.value = null
    veiled.veilScale.value.set(0, 0)
  }
}
