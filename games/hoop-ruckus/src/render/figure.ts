import { Color, DoubleSide, Group, Matrix4, SkinnedMesh, type BufferGeometry, type MeshStandardMaterialParameters, type Texture } from 'three'

import type { Traits } from '../simulation/roster.ts'
import { regions, weave } from './kit.ts'
import { HeadKit, looks, skullRings } from './looks.ts'
import { blob, finish, hinge, loft, rigid, Sculpture, sweep, type Bind } from './sculpt.ts'
import { bone, buildSkeleton, hipX, level, shoulderX, type Bones, type Build, type Joints } from './skeleton.ts'
import { Surface } from './surface.ts'

export interface Figure {
  root: Group
  mesh: SkinnedMesh
  skeleton: Joints
  // The shape for the menu, and one with a quarter of the triangles for a match.
  shapes: { full: BufferGeometry; light: BufferGeometry }
  bones: Bones
  build: Build
}

// Lights the edges of a figure from behind, so players stand out from the floor.
const edges = new Color(0xffe2b8).multiplyScalar(0.42)

// Skin, hair, eyes and cloth in one material. Light soaks into skin and comes back redder where
// the sun fades out, hair shines in a band around the head, and cloth has a fuzz that glows at
// its edges.
const bodily = (parameters: MeshStandardMaterialParameters, cloth = false) => new Surface(parameters, shader => {
  shader.uniforms.rimColor = { value: edges }
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float finish;\nvarying float vFinish;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nvarying float vFinish;')
    .replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      float skin = 1.0 - min(1.0, abs(vFinish - 1.0)), hair = 1.0 - min(1.0, abs(vFinish - 2.0)), eye = step(2.5, vFinish);
      roughnessFactor = mix(roughnessFactor, 0.5, skin);
      roughnessFactor = mix(roughnessFactor, 0.4, hair);
      roughnessFactor = mix(roughnessFactor, 0.09, eye);`)
    .replace('#include <opaque_fragment>', `
      vec3 seenFrom = normalize(vViewPosition);
      float rim = pow(1.0 - saturate(dot(normal, seenFrom)), 3.0);
      outgoingLight += rimColor * rim * (0.55 + 0.45 * normal.y);
      #if NUM_DIR_LIGHTS > 0
        vec3 sunward = directionalLights[0].direction;
        float lit = dot(normal, sunward);
        float fade = smoothstep(-0.3, 0.12, lit) * (1.0 - smoothstep(0.12, 0.6, lit));
        outgoingLight += skin * fade * diffuseColor.rgb * vec3(0.075, 0.017, 0.008) * directionalLights[0].color;
        float band = 1.0 - abs(dot(normalize(sunward + seenFrom), normalize(viewMatrix[1].xyz)) - 0.62) * 5.0;
        outgoingLight += hair * smoothstep(0.0, 1.0, band) * saturate(lit) * (diffuseColor.rgb + 0.05) * 0.1 * directionalLights[0].color;
      #endif
      ${cloth ? 'outgoingLight += diffuseColor.rgb * pow(1.0 - saturate(dot(normal, seenFrom)), 2.2) * 0.3;' : ''}
      #include <opaque_fragment>`)
})

// The torso bends over both spine joints.
const trunk = (height: number): Bind => (_x, y) => {
  const at = y / height
  if (at < level.spine + 0.04) return hinge(bone.spine, bone.hips, height * (level.spine + 0.03), height * (level.spine - 0.03))(0, y, 0)
  return hinge(bone.chest, bone.spine, height * (level.chest + 0.04), height * (level.chest - 0.04))(0, y, 0)
}

function torso(sculpture: Sculpture, { height: h, bulk }: Build) {
  const belly = Math.max(0, bulk - 1) * 0.09
  sculpture.add(loft([
    { y: 0.432 * h, rx: 0.101 * bulk * h, rz: 0.083 * bulk * h, square: 2.3 },
    { y: 0.47 * h, rx: 0.097 * bulk * h, rz: (0.079 + belly * 0.4) * bulk * h, z: belly * 0.4 * h, square: 2.3 },
    { y: 0.54 * h, rx: 0.089 * bulk * h, rz: (0.07 + belly * 0.7) * bulk * h, z: belly * 0.5 * h, square: 2.3 },
    { y: 0.62 * h, rx: 0.104 * bulk * h, rz: 0.078 * bulk * h, z: 0.006 * h, square: 2.4 },
    { y: 0.69 * h, rx: (0.02 + 0.094 * bulk) * h, rz: 0.081 * bulk * h, z: 0.004 * h, square: 2.4 },
    { y: 0.735 * h, rx: (0.025 + 0.084 * bulk) * h, rz: 0.07 * bulk * h, square: 2.2 },
    { y: 0.768 * h, rx: 0.072 * bulk * h, rz: 0.055 * bulk * h },
    { y: 0.782 * h, rx: 0.042 * h, rz: 0.04 * h },
  ], 40, 5), 0xffffff, trunk(h), undefined, regions.jersey)
}

function shorts(sculpture: Sculpture, build: Build) {
  const { height: h, bulk, limb } = build
  const wide = 0.06 * h * (0.45 * bulk + 0.55 * limb)
  sculpture.add(loft([
    { y: 0.412 * h, rx: 0.05 * bulk * h, rz: 0.04 * bulk * h },
    { y: 0.435 * h, rx: 0.084 * bulk * h, rz: 0.066 * bulk * h },
    { y: 0.48 * h, rx: 0.088 * bulk * h, rz: 0.069 * bulk * h },
    { y: 0.5 * h, rx: 0.08 * bulk * h, rz: 0.062 * bulk * h },
  ], 30), 0xffffff, rigid(bone.hips), undefined, regions.seat)

  for (const side of [1, -1]) {
    const x = side * hipX(build)
    sculpture.add(loft([
      { y: 0.282 * h, rx: wide * 1.14, rz: wide * 1.2, x: x * 1.12 },
      { y: 0.29 * h, rx: wide * 1.2, rz: wide * 1.26, x: x * 1.12 },
      { y: 0.36 * h, rx: wide * 1.09, rz: wide * 1.16, x: x * 1.06 },
      { y: 0.43 * h, rx: wide, rz: wide * 1.1, x },
      { y: 0.465 * h, rx: wide * 0.84, rz: wide * 0.95, x: x * 0.92 },
    ], 30), 0xffffff, hinge(bone.hips, side > 0 ? bone.legL : bone.legR, 0.485 * h, 0.415 * h), undefined, regions.leg)
  }
}

function arm(sculpture: Sculpture, build: Build, side: 1 | -1, skin: number, sleeve?: number) {
  const { height: h, limb } = build
  const [upper, fore, hand] = side > 0 ? [bone.armL, bone.foreL, bone.handL] : [bone.armR, bone.foreR, bone.handR]
  const x = side * shoulderX(build)
  const r = h * limb
  const bend = hinge(upper, fore, (level.elbow + 0.02) * h, (level.elbow - 0.02) * h)

  sculpture.add(loft([
    { y: 0.769 * h, rx: 0.004 * r, x: x * 0.95 },
    { y: 0.762 * h, rx: 0.024 * r, x: x * 0.95 },
    { y: 0.735 * h, rx: 0.042 * r, x: x * 0.98 },
    { y: 0.69 * h, rx: 0.041 * r, x },
    { y: 0.63 * h, rx: 0.036 * r, x },
    { y: 0.572 * h, rx: 0.031 * r, x },
    { y: 0.525 * h, rx: 0.034 * r, x },
    { y: 0.46 * h, rx: 0.026 * r, x },
    { y: 0.415 * h, rx: 0.022 * r, x },
  ], 18), skin, bend)

  if (sleeve !== undefined) {
    sculpture.add(loft([
      { y: 0.665 * h, rx: 0.0405 * r, x }, { y: 0.66 * h, rx: 0.0445 * r, x }, { y: 0.63 * h, rx: 0.0395 * r, x },
      { y: 0.572 * h, rx: 0.0345 * r, x }, { y: 0.525 * h, rx: 0.0375 * r, x }, { y: 0.46 * h, rx: 0.0295 * r, x }, { y: 0.44 * h, rx: 0.026 * r, x },
    ], 18), sleeve, bend)
  } else {
    // A sweatband on the wrist.
    sculpture.add(loft([
      { y: 0.462 * h, rx: 0.025 * r, x }, { y: 0.458 * h, rx: 0.031 * r, x }, { y: 0.437 * h, rx: 0.03 * r, x }, { y: 0.433 * h, rx: 0.024 * r, x },
    ], 18), 0xffffff, bend)
  }

  // An oversized cartoon hand: palm facing the body, four curled fingers and a thumb.
  const palm = 0.036 * h * (0.7 + 0.3 * limb)
  const wrist = level.wrist * h
  sculpture.add(blob(palm * 0.62, palm * 1.12, palm), skin, rigid(hand), new Matrix4().makeTranslation(x, wrist - palm * 0.95, 0))
  for (let i = 0; i < 4; i++) {
    const z = (1.5 - i) * palm * 0.5
    const long = i === 0 || i === 3 ? 0.86 : 1
    sculpture.add(sweep([
      [x, wrist - palm * 1.5, z], [x - side * palm * 0.05, wrist - palm * (1.5 + 0.8 * long), z * 1.04],
      [x - side * palm * 0.38, wrist - palm * (1.5 + 1.35 * long), z * 1.02],
    ], [palm * 0.27, palm * 0.27, palm * 0.16], 1, 8, 4), skin, rigid(hand))
  }
  sculpture.add(sweep([
    [x, wrist - palm * 0.7, palm * 0.6], [x - side * palm * 0.25, wrist - palm * 1.25, palm * 1.3], [x - side * palm * 0.4, wrist - palm * 1.75, palm * 1.42],
  ], [palm * 0.34, palm * 0.3, palm * 0.17], 1, 8, 4), skin, rigid(hand))
}

function leg(sculpture: Sculpture, build: Build, side: 1 | -1, skin: number, sock: number, shoe: number) {
  const { height: h, limb } = build
  const [upper, shin, foot] = side > 0 ? [bone.legL, bone.shinL, bone.footL] : [bone.legR, bone.shinR, bone.footR]
  const x = side * hipX(build)
  const r = h * limb
  const bend = hinge(upper, shin, (level.knee + 0.025) * h, (level.knee - 0.025) * h)

  sculpture.add(loft([
    { y: 0.44 * h, rx: 0.055 * r, x }, { y: 0.36 * h, rx: 0.052 * r, x }, { y: 0.29 * h, rx: 0.042 * r, x },
    { y: 0.255 * h, rx: 0.039 * r, x, z: 0.003 * h }, { y: 0.2 * h, rx: 0.042 * r, x, z: -0.006 * h },
    { y: 0.12 * h, rx: 0.031 * r, x, z: -0.003 * h }, { y: 0.06 * h, rx: 0.026 * r, x },
  ], 20), skin, bend)
  sculpture.add(loft([
    { y: 0.176 * h, rx: 0.037 * r, x, z: -0.005 * h }, { y: 0.172 * h, rx: 0.0445 * r, x, z: -0.005 * h },
    { y: 0.15 * h, rx: 0.041 * r, x, z: -0.004 * h }, { y: 0.1 * h, rx: 0.034 * r, x }, { y: 0.06 * h, rx: 0.031 * r, x },
  ], 20), sock, bend)

  // Shoes are lofted from heel to toe, then laid flat: loft height becomes +z and -z becomes up.
  const lay = new Matrix4().makeTranslation(x + side * 0.004 * h, 0, 0).multiply(new Matrix4().makeRotationX(Math.PI / 2))
  const w = h * (0.72 + 0.28 * limb)
  const section = (y: number, rx: number, tall: number, base = 0, square = 2.6) =>
    ({ y: y * h, rx: rx * w, rz: tall / 2 * w, z: -(base + tall / 2) * w, square })
  const grip = rigid(foot)

  sculpture.add(loft([
    section(-0.064, 0.001, 0.002, 0.011), section(-0.06, 0.03, 0.024, 0, 4), section(-0.02, 0.036, 0.024, 0, 4),
    section(0.03, 0.037, 0.022, 0, 4), section(0.085, 0.046, 0.022, 0, 4), section(0.12, 0.038, 0.022, 0.002, 3.4), section(0.133, 0.022, 0.017, 0.005, 2.4), section(0.137, 0.001, 0.002, 0.013),
  ], 24), 0xfffaf0, grip, lay)
  sculpture.add(loft([
    section(-0.058, 0.004, 0.02, 0.03), section(-0.054, 0.028, 0.062, 0.012), section(-0.02, 0.034, 0.074, 0.012),
    section(0.03, 0.035, 0.062, 0.012), section(0.075, 0.042, 0.042, 0.012), section(0.112, 0.034, 0.03, 0.012), section(0.127, 0.004, 0.012, 0.018),
  ], 24), shoe, grip, lay)
  sculpture.add(loft([
    { y: 0.05 * h, rx: 0.039 * w, rz: 0.043 * w, x, z: -0.006 * h }, { y: 0.094 * h, rx: 0.041 * w, rz: 0.044 * w, x, z: -0.006 * h },
    { y: 0.101 * h, rx: 0.033 * w, rz: 0.036 * w, x, z: -0.006 * h },
  ], 20), shoe, grip)
  for (let i = 0; i < 3; i++) {
    const z = (0.032 + i * 0.019) * h
    const y = (0.083 - i * 0.0105) * w
    sculpture.add(sweep([[x - 0.024 * w, y - 0.012 * w, z], [x, y, z], [x + 0.024 * w, y - 0.012 * w, z]], [0.0045 * w, 0.0055 * w, 0.0045 * w], 1, 6, 3), 0xffffff, grip)
  }
}

function face(head: HeadKit, skin: number, shade: number, brow: number, iris: number) {
  head.add(loft(skullRings, 36, 5), skin)
  head.add(blob(0.05, 0.052, 0.06), shade, 0, 0.375, 0.43)

  for (const side of [1, -1]) {
    head.add(blob(0.055, 0.095, 0.06), skin, side * 0.42, 0.46, -0.03, 0, side * 0.35)
    head.add(blob(0.028, 0.055, 0.03), shade, side * 0.45, 0.46, 0.0, 0, side * 0.35)

    head.add(blob(0.088, 0.112, 0.045), 0xffffff, side * 0.165, 0.5, 0.375, -0.06, side * 0.38, 0, bone.eyes)
    head.add(blob(0.054, 0.08, 0.03), iris, side * 0.158, 0.497, 0.408, -0.06, side * 0.34, 0, bone.eyes)
    head.add(blob(0.019, 0.024, 0.014), 0xffffff, side * 0.158 + 0.02, 0.53, 0.437, 0, side * 0.3, 0, bone.eyes)

    const joint = side > 0 ? bone.browL : bone.browR
    head.add(sweep([[side * 0.065, 0.665, 0.435], [side * 0.165, 0.7, 0.425], [side * 0.265, 0.672, 0.365]], [0.02, 0.036, 0.014]), brow, 0, 0, 0, 0, 0, 0, joint)
  }

  // The mouth bone squashes this into a line, and opens it to shout.
  head.add(blob(0.1, 0.075, 0.03), 0x4a1420, 0, 0.225, 0.398, 0.14, 0, 0, bone.mouth)
  head.add(blob(0.062, 0.034, 0.02), 0xe8646a, 0, 0.198, 0.413, 0.14, 0, 0, bone.mouth)
}

export function buildFigure(traits: Traits, kit: Texture | null): Figure {
  const look = looks[traits.id]
  const { height: h } = traits
  const build: Build = { height: h, bulk: look.bulk, limb: look.limb, skull: look.skull * h }
  const made = new Map([[look.skin, finish.skin], [look.shade, finish.skin], [look.hair, finish.hair]])
  const sculpture = new Sculpture((color, joint) => joint === bone.eyes ? finish.eye : made.get(color) ?? finish.plain)

  torso(sculpture, build)
  shorts(sculpture, build)
  sculpture.add(loft([{ y: 0.74 * h, rx: 0.036 * h * look.limb }, { y: 0.8 * h, rx: 0.035 * h * look.limb }, { y: 0.83 * h, rx: 0.034 * h * look.limb }], 18), look.skin, rigid(bone.neck))
  for (const side of [1, -1] as const) {
    arm(sculpture, build, side, look.skin, side < 0 ? look.sleeve : undefined)
    leg(sculpture, build, side, look.skin, look.sock, look.shoe)
  }

  const head = new HeadKit(sculpture, new Matrix4()
    .makeTranslation(0, level.neck * h, 0).multiply(new Matrix4().makeScale(build.skull, build.skull, build.skull)))
  face(head, look.skin, look.shade, look.hair === 0xe4e7f7 ? 0x9aa0c4 : look.hair, look.iris)
  look.extras(head)

  const { bones, skeleton } = buildSkeleton(build)
  const shapes = sculpture.build()
  const mesh = new SkinnedMesh(shapes.full, [
    bodily({ vertexColors: true, roughness: 0.55, side: DoubleSide }),
    bodily({ vertexColors: true, map: kit, normalMap: kit && weave(), roughness: 0.82, side: DoubleSide }, true),
  ])
  mesh.add(bones.hips)
  mesh.bind(skeleton)
  mesh.castShadow = mesh.receiveShadow = true
  // Poses move limbs far outside the rest pose's bounds.
  mesh.frustumCulled = false

  const root = new Group()
  root.add(mesh)
  return { root, mesh, skeleton, shapes, bones, build }
}
