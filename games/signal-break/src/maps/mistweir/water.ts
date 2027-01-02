import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, type Texture } from 'three'
import { arches, sluices } from './layout.ts'
import { mx, mz, yard } from './plan.ts'

// Threads of water run down the gates and drip from the aqueduct: the place
// along the wall, the height where each begins, its width and its foot.
const { x, z } = sluices
const threads: readonly (readonly [x: number, z: number, top: number, wide: number])[] = [
  ...([[1.85, 2.72, .2], [3.4, 1.02, .34], [5.95, 1.82, .24], [8.95, 1.82, .2], [11.7, 1.02, .4], [13.1, 2.72, .18], [16.1, 2.72, .2],
    [17.7, 1.02, .32], [20.1, 1.82, .18]] as const)
    .map(([along, high, wide]) => [x + .06, z + along, yard + high, wide] as const),
  [mx(arches.x0) - .13, mz(147), arches.top, .13], [mx(arches.x0) - .13, mz(137.5), arches.top, .09],
]

export function water(stains: Texture, clock: { value: number }) {
  const plane = new PlaneGeometry(), geometry = new InstancedBufferGeometry()
  geometry.index = plane.index
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('thread', new InstancedBufferAttribute(new Float32Array(threads.flat()), 4))
  geometry.instanceCount = threads.length
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { stains: { value: stains }, clock }, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 thread;
      varying vec3 run;
      varying float side, fallen;
      void main() {
        float high = thread.z - ${yard.toFixed(1)};
        side = position.x * 2.0;
        // It spreads a little on its way down.
        float wide = thread.w * mix(1.35, .8, position.y + .5);
        run = vec3(position.x * wide, (position.y + .5) * high, thread.y * 3.1);
        fallen = high - run.y;
        // The walls behind face west, so left and right run along Z.
        vec3 place = vec3(thread.x, ${yard.toFixed(1)} + run.y, thread.y + run.x);
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D stains;
      uniform float clock;
      varying vec3 run;
      varying float side, fallen;
      void main() {
        float quick = texture2D(stains, vec2(run.x * 2.3 + run.z, run.y * .11 + clock * .62)).r;
        float slow = texture2D(stains, vec2(run.x * 4.1 - run.z, run.y * .06 + clock * .41)).r;
        // Thin at its source, and torn into strands rather than one bright bar.
        float body = smoothstep(.55, 1.5, quick + slow) * (1.0 - side * side) * smoothstep(0.0, .5, fallen);
        gl_FragColor = vec4(vec3(.62, .69, .69), .5 * body);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  return mesh
}
