import { BackSide, BoxGeometry, ConeGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three'

import { Assembly } from '../../render/assembly.ts'
import { grain } from '../../render/buffers.ts'
import { Random } from '../../simulation/random.ts'

// Towards the low sun, off to the left.
export const sunDirection = new Vector3(-0.62, 0.62, 0.36).normalize()

// A sunset painted by direction alone, so it also lights the scene as an environment map.
export function buildSky() {
  const glow = new Vector3(-0.72, 0.17, -0.68).normalize()
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { glow: { value: glow } },
    vertexShader: `
      varying vec3 vWay;
      void main() {
        vWay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vWay;
      uniform vec3 glow;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      ${grain}
      void main() {
        vec3 way = normalize(vWay);
        float up = way.y;
        vec3 color = mix(vec3(1.0, 0.62, 0.36), vec3(0.98, 0.72, 0.6), smoothstep(-0.02, 0.12, up));
        color = mix(color, vec3(0.62, 0.66, 0.86), smoothstep(0.1, 0.42, up));
        color = mix(color, vec3(0.22, 0.42, 0.72), smoothstep(0.35, 0.95, up));

        // Long flat clouds, lit from below.
        vec2 drift = way.xz / max(0.12, up + 0.16) * vec2(1.1, 2.6);
        float cloud = noise(drift) * 0.6 + noise(drift * 2.3 + 4.0) * 0.3 + noise(drift * 5.1) * 0.1;
        cloud = smoothstep(0.52, 0.72, cloud) * smoothstep(0.02, 0.16, up) * (1.0 - smoothstep(0.45, 0.8, up));
        color = mix(color, mix(vec3(1.0, 0.56, 0.42), vec3(1.0, 0.86, 0.76), smoothstep(0.5, 0.8, cloud)), cloud * 0.75);

        float sun = max(0.0, dot(way, glow));
        color += vec3(1.0, 0.62, 0.3) * (pow(sun, 24.0) * 0.55 + pow(sun, 900.0) * 6.0);
        // Below the horizon, a warm bounce off the deck.
        color = mix(color, vec3(0.62, 0.5, 0.42), smoothstep(0.0, -0.25, up));
        gl_FragColor = vec4(grain(color), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const sky = new Mesh(new SphereGeometry(150, 40, 24), material)
  sky.renderOrder = -1
  return sky
}

// The bay and a hillside town, far enough back to need no shadows.
export function buildBay() {
  const group = new Group()
  const random = new Random(64)

  const sea = new Mesh(new PlaneGeometry(260, 90), new MeshBasicMaterial({ color: 0x5fa3b4 }))
  sea.rotation.x = -Math.PI / 2
  sea.position.set(0, 0.6, -66)
  group.add(sea)

  const town = new Assembly()
  const hill = new SphereGeometry(1, 30, 16)
  town.add(hill, 0x6f9477, { x: 38, y: -2, z: -62, w: 34, h: 13, d: 17 })
  town.add(hill, 0x84a184, { x: 66, y: -2, z: -56, w: 30, h: 17, d: 18 })
  town.add(hill, 0x7f8fae, { x: -64, y: -2, z: -92, w: 46, h: 12, d: 14 })
  town.add(hill, 0x93a0ba, { x: -22, y: -2, z: -98, w: 36, h: 8, d: 12 })

  // White houses climb the near hill, each a step above the last row.
  const box = new BoxGeometry()
  const roof = new ConeGeometry(0.78, 0.5, 4)
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 13 - row; i++) {
      const x = 14 + row * 2.6 + i * 3.4 + random.between(-0.7, 0.7)
      const rise = 13 * Math.sqrt(Math.max(0, 1 - ((x - 38) / 34) ** 2 - ((13 - row * 2.2) / 17) ** 2)) - 2
      const z = -49 - row * 2.2
      const w = random.between(2, 3)
      const h = random.between(1.8, 3)
      town.add(box, [0xfff3df, 0xffe3c2, 0xf7cfae, 0xfbe9d8][Math.floor(random.next() * 4)]!, { x, y: rise + h / 2, z, w, h, d: 2 })
      town.add(roof, 0xd4694a, { x, y: rise + h + 0.42, z, yaw: Math.PI / 4, w: w * 0.98, h: 1.7, d: 2 })
      for (const side of [-0.25, 0.25]) town.add(box, random.next() < 0.45 ? 0xffd27a : 0x4f6d84, { x: x + side * w, y: rise + h * 0.6, z: z + 1.02, w: 0.36, h: 0.55, d: 0.05 })
    }
  }

  // A lighthouse on the point.
  town.add(box, 0xfff3df, { x: -34, y: 4.4, z: -78, w: 2.2, h: 9, d: 2.2 })
  for (const y of [2.4, 5.4]) town.add(box, 0xff6a4d, { x: -34, y, z: -77.9, w: 2.24, h: 1.4, d: 2.24 })
  town.add(box, 0xffd98a, { x: -34, y: 9.6, z: -78, w: 1.5, h: 1.3, d: 1.5 }).add(roof, 0xff6a4d, { x: -34, y: 10.8, z: -78, yaw: Math.PI / 4, w: 1.7, h: 2.4, d: 1.7 })
  town.add(hill, 0x6d7f86, { x: -34, y: -0.4, z: -78, w: 8, h: 1.8, d: 4 })

  // Sails out on the water.
  for (const [x, z, size] of [[-12, -72, 1.3], [-4, -84, 1], [-20, -64, 1.6]] as const) {
    town.add(new ConeGeometry(1, 3, 3), 0xfff7ea, { x, y: 1 + size * 1.6, z, w: size, h: size, d: size * 0.2 })
    town.add(box, 0xb9563f, { x, y: 0.9, z, w: size * 1.8, h: 0.35, d: size * 0.5 })
  }

  const mesh = town.build(0.95, false)
  mesh.receiveShadow = false
  group.add(mesh)
  return group
}
