import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, ShaderMaterial, type Texture } from 'three'
import { mx, mz } from './plan.ts'

// How far the ground reaches, and the colour in which it meets the mountains.
const reach = 262
const middle = { x: 84, z: 44 }

// The mountains stand so far off that they never shift against each other.
// The picture holds half of the horizon in each of its two rows.
const view = { low: -1.2, high: 14 }
function mountains(peaks: Texture) {
  const position: number[] = [], uv: number[] = [], index: number[] = [], steps = 64, radius = 240
  for (const row of [0, 1]) for (let i = 0; i <= steps; i++) for (const [v, angle] of [[0, view.low], [1, view.high]] as const) {
    const turn = Math.PI * (row + i / steps) - Math.PI
    position.push(Math.cos(turn) * radius, Math.tan(angle * Math.PI / 180) * radius, Math.sin(turn) * radius)
    uv.push(i / steps, (1 - row + v) / 2 + (v ? -.0008 : .0008))
    if (i === steps || v) continue
    const q = 2 * (row * (steps + 1) + i)
    index.push(q, q + 1, q + 2, q + 2, q + 1, q + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ map: peaks, transparent: true, depthWrite: false, fog: false }))
  mesh.frustumCulled = false
  mesh.renderOrder = -.95
  mesh.onBeforeRender = (_renderer, _scene, camera) => mesh.matrixWorld.copyPosition(camera.matrixWorld)
  return mesh
}

// Where one can look down into the mine.
const pits = [[400, 231.5, 477, 335], [419.5, 209, 456.5, 231.5], [501.5, 536, 543, 575.5], [414, 460, 422, 466]].map(([x0, z0, x1, z1]) =>
  [mx(x0!), mz(z0!), mx(x1!), mz(z1!)].map(v => v.toFixed(2)))

// The plain outside: stony ground with frost in its hollows, and the pans in
// which brine dries, still as mirrors.
function plain(weather: Texture, panorama: Texture) {
  const geometry = new BufferGeometry()
  const position: number[] = [], index: number[] = [], n = 40
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    position.push(middle.x + (i / n * 2 - 1) * reach, 0, middle.z + (j / n * 2 - 1) * reach)
    if (i === n || j === n) continue
    const q = j * (n + 1) + i
    index.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2)
  }
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { weather: { value: weather }, panorama: { value: panorama } },
    vertexShader: `
      varying vec3 place;
      void main() {
        place = position + vec3(0.0, -.14, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D weather;
      uniform sampler2D panorama;
      varying vec3 place;
      void main() {
        // Ways down into the mine are open here.
        if (${pits.map(([x0, z0, x1, z1]) => `(place.x > ${x0} && place.x < ${x1} && place.z > ${z0} && place.z < ${z1})`).join(' || ')})
          discard;
        vec3 away = place - cameraPosition;
        float d = length(away);
        away /= d;
        float broad = texture2D(weather, place.xz * .0061).g, fine = texture2D(weather, place.zx * .037 + .3).g;
        float grain = texture2D(weather, place.xz * .29).b;
        float frost = smoothstep(.40, .62, .62 * broad + .38 * fine + .10 * (grain - .5));
        vec3 colour = mix(vec3(.060, .066, .082), vec3(.205, .245, .345), frost) * (.86 + .28 * grain);

        // The pans lie in rows to the south, parted by low dykes.
        vec2 field = (place.xz - vec2(60.0, 104.0)) / vec2(17.0, 12.0);
        vec2 cell = abs(fract(field) - .5) * vec2(17.0, 12.0), edge = fwidth(place.xz) * .7;
        float bank = max(smoothstep(8.5 - .45 - edge.x, 8.5 - .45 + edge.x, cell.x),
          smoothstep(6.0 - .45 - edge.y, 6.0 - .45 + edge.y, cell.y));
        float inside = step(0.0, field.y) * step(-9.0, field.x) * step(field.x, 9.0);
        vec3 mirror = reflect(away, vec3(0.0, 1.0, 0.0));
        vec2 at = vec2(atan(mirror.z, mirror.x) / 6.28318 + .5, .5 + asin(clamp(mirror.y, -1.0, 1.0)) / 3.14159);
        vec3 brine = mix(vec3(.05, .07, .10), 1.2 * textureLod(panorama, at, 1.0).rgb, .30 + .60 * pow(1.0 - mirror.y, 4.0));
        vec3 pan = mix(brine, vec3(.30, .33, .42), max(bank, smoothstep(.52, .60, fine) * .8));
        colour = mix(colour, pan, inside);
        colour = mix(colour, vec3(.112, .141, .223), 1.0 - exp(-.000052 * d * d));
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = -.9
  return mesh
}

export function land(peaks: Texture, weather: Texture, panorama: Texture) {
  return new Group().add(mountains(peaks), plain(weather, panorama))
}
