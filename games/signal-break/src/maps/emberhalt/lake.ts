import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, Path, ShaderMaterial, Shape, ShapeGeometry, Vector2, type Texture,
} from 'three'
import { skyLight } from '../daylight.ts'
import { hour } from './lighting.ts'
import { lake as bays, m, planSize, waterline } from './plan.ts'
import { openLight, toSun, type Clock } from './outdoors.ts'
import { deck, length, line, parapet, pier, span, trainLength } from './viaduct.ts'

// The far shore is a picture of the hills seen from the middle of the town. It
// stands upright round the lake, where the water meets the land.
const middle = { x: 54, z: 54 }
const shoreline = 186
// The height from which it was drawn, and the angles between which it reaches.
const eye = 4, low = -1.6, high = 14

// Two rows from the north-west over the east to the south-west, in degrees.
// Houses hide the rest.
const [from, each] = [-138, 151]
const gl = (value: number) => value.toFixed(4)
const spot = ({ x, z }: { x: number, z: number }) => `vec2(${gl(x)}, ${gl(z)})`
const shorePicture = `
  uniform sampler2D shore;
  vec4 shoreAt(vec3 at, float blur) {
    vec2 out_ = at.xz - ${spot(middle)};
    float turn = degrees(atan(out_.y, out_.x)), row = step(${gl(from + each)}, turn);
    float u = (turn - ${gl(from)} - ${gl(each)} * row) / ${gl(each)};
    float v = (degrees(atan((at.y - ${gl(eye)}) / ${gl(shoreline)})) - ${gl(low)}) / ${gl(high - low)};
    vec4 land = textureLod(shore, vec2(u, (clamp(v, .006, .994) + 1.0 - row) * .5), blur);
    return land * step(0.0, u) * step(u, 1.0) * step(v, 1.0);
  }`

// What a mirrored ray meets: the train and the viaduct, the far shore or the
// sky. All of it is flat, so the water needs no second view of the scene.
const mirrored = `
  uniform sampler2D panorama;
  uniform float train;
  ${skyLight(hour)}
  ${shorePicture}
  ${openLight}

  vec4 viaductAt(vec3 from, vec3 ray) {
    vec2 away = ${spot(line.out)}, along = ${spot(line.way)}, start = from.xz - ${spot(line)};
    float speed = dot(ray.xz, away), t = (${gl(-line.half)} - dot(start, away)) / speed;
    if (speed <= 0.0 || t <= 0.0) return vec4(0.0);
    float u = dot(start + ray.xz * t, along), y = from.y + ray.y * t;
    if (u < 0.0 || u > ${gl(length)} || y > ${gl(deck + 5)}) return vec4(0.0);
    float soft = .02 + .012 * t;
    // Arches are half ellipses between the piers.
    float bay = (fract(u / ${gl(span)}) - .5) * ${gl(span)}, half_ = ${gl((span - pier) / 2)};
    float crown = ${gl(deck - 2.1)} - half_ * .98 * (1.0 - sqrt(max(0.0, 1.0 - bay * bay / (half_ * half_))));
    float open = smoothstep(-soft, soft, half_ - abs(bay)) * smoothstep(-soft, soft, crown - y);
    float solid = smoothstep(-soft, soft, ${gl(deck + parapet)} - y) * (1.0 - open);
    vec3 facing = vec3(-away.x, 0.0, -away.y), stone = openLight(vec3(.40, .37, .31) * (.88 + .12 * sin(u * 1.7)), facing, toSun);
    float back = train - u, above = y - ${gl(deck)};
    float coach = smoothstep(-.3, .3, back) * smoothstep(-.3, .3, ${gl(trainLength)} - back);
    coach *= smoothstep(-soft, soft, 4.1 - above) * smoothstep(-soft, soft, above);
    vec3 paint = mix(vec3(.15, .035, .028), vec3(.42, .38, .29), smoothstep(2.1, 2.3, above) * smoothstep(3.3, 3.1, above));
    paint = back < 17.0 ? vec3(.02) : paint;
    vec3 colour = mix(openLight(paint, facing, toSun), stone, solid);
    return vec4(colour, max(solid, coach));
  }

  vec3 beyond(vec3 from, vec3 ray, float blur) {
    // Up to the upright picture round the lake.
    vec2 start = from.xz - ${spot(middle)}, way = ray.xz;
    float a = dot(way, way), b = dot(start, way), c = dot(start, start) - ${gl(shoreline ** 2)};
    vec3 at = from + ray * ((sqrt(max(0.0, b * b - a * c)) - b) / max(a, 1e-5));
    vec2 coord = vec2(atan(ray.z, ray.x) / 6.2831853 + .5, .5 + asin(clamp(ray.y, -1.0, 1.0)) / 3.14159265);
    vec3 colour = skyLight(ray, textureLod(panorama, coord, 2.0).rgb, toSun);
    vec4 land = shoreAt(at, blur);
    colour = mix(colour, land.rgb, land.a);
    vec4 stone = viaductAt(from, ray);
    return mix(colour, stone.rgb, stone.a);
  }`

// Water all round the town. Its floors lie below it in places, so it has a
// hole with the shape of the walls.
function surface() {
  const outline = new Shape(Array.from({ length: 72 }, (_, i) => {
    const angle = 2 * Math.PI * i / 72
    return new Vector2(middle.x + shoreline * 1.004 * Math.cos(angle), middle.z + shoreline * 1.004 * Math.sin(angle))
  }))
  const [north, east] = bays as [typeof bays[0], typeof bays[0]], end = m(planSize)
  outline.holes.push(new Path(([
    [0, 0], [0, end], [end, end], [end, m(east.z1)], [m(east.x0), m(east.z1)],
    [m(east.x0), m(north.z1)], [m(north.x0), m(north.z1)], [m(north.x0), 0],
  ] as const).map(([x, z]) => new Vector2(x, z))))
  // The shape lies in X and Y and turns over, which shows its back.
  const geometry = new ShapeGeometry(outline), position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i), waterline, position.getY(i))
  return geometry
}

export interface Sights { shore: Texture, panorama: Texture, swell: Texture, weather: Texture }
export function water({ shore, panorama, swell, weather }: Sights, { time, train }: Clock) {
  const mesh = new Mesh(surface(), new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      shore: { value: shore }, panorama: { value: panorama }, swell: { value: swell }, weather: { value: weather }, toSun, time, train,
    },
    vertexShader: `
      varying vec3 place;
      void main() {
        place = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D swell, weather;
      uniform vec3 toSun;
      uniform float time;
      varying vec3 place;
      ${mirrored}
      void main() {
        vec3 away = place - cameraPosition;
        float range = length(away);
        away /= range;
        // Breaths of wind ruffle parts of the lake and leave the rest smooth.
        float breeze = smoothstep(.34, .70, .6 * texture2D(weather, place.xz / 96.0 + time * vec2(.0021, .0013)).g
          + .4 * texture2D(weather, place.zx / 37.0 - time * vec2(.0017, .0032)).g);
        vec3 broad = texture2D(swell, place.xz / 17.0 + time * vec2(.011, .016)).rgb - .5;
        vec3 fine = texture2D(swell, place.zx / 4.7 + time * vec2(.031, -.024)).rgb - .5;
        float calm = 1.0 - smoothstep(30.0, 170.0, range);
        vec2 slope = (broad.xy * .085 + fine.yx * .065 * calm) * mix(.34, 1.35, breeze) * mix(.55, 1.0, calm);
        vec3 normal = normalize(vec3(slope.x, 1.0, slope.y));
        vec3 ray = reflect(away, normal);
        ray.y = abs(ray.y) + .0015;
        ray = normalize(ray);
        vec3 mirror = beyond(place, ray, mix(.8, 2.6, breeze));
        float fresnel = .02 + .98 * pow(1.0 - clamp(dot(-away, normal), 0.0, 1.0), 5.0);
        // Deep water is green-black, and a little lighter where the sun enters it.
        vec3 body = mix(vec3(.010, .034, .036), vec3(.016, .058, .056), smoothstep(-.1, .3, broad.b + fine.b));
        vec3 colour = mix(body, mirror, fresnel);
        // Widen the glitter where a pixel spans many ripples.
        vec3 dx = dFdx(ray), dy = dFdy(ray);
        float wide = .0009 + min(.006, .1 * (dot(dx, dx) + dot(dy, dy))), facing = dot(ray, toSun);
        colour += vec3(1.0, .90, .72) * min(6.0, .011 / wide * exp((facing - 1.0) / wide)) * (.3 + .7 * breeze);
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  return mesh
}

// The upright picture itself.
export function farShore(shore: Texture) {
  const steps = 72, position: number[] = [], index: number[] = [], top = eye + shoreline * Math.tan(high * Math.PI / 180)
  for (let i = 0; i <= steps; i++) for (const y of [waterline - .05, top]) {
    const angle = (from + 2 * each * i / steps) * Math.PI / 180
    position.push(middle.x + shoreline * Math.cos(angle), y, middle.z + shoreline * Math.sin(angle))
    if (y < top && i < steps) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { shore: { value: shore } }, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 place;
      void main() {
        place = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 place;
      ${shorePicture}
      void main() {
        vec4 land = shoreAt(place, 0.0);
        if (land.a < .004) discard;
        gl_FragColor = land;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = -.9
  return mesh
}
