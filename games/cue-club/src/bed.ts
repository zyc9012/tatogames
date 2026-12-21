import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh,
  MeshBasicMaterial, MeshPhongMaterial, Path, RepeatWrapping, ShaderMaterial, Shape, ShapeGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

import { grain, texture, timber } from './materials.ts'
import { cushions, halfLength, halfWidth, headSpot, pockets, radius } from './table.ts'

export const railHeight = 0.05

function cloth() {
  const weave = texture(256, 256, ctx => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#999'

    for (let i = 0; i < 256; i += 4) {
      ctx.fillRect(i, 0, 1, 256)
      ctx.fillRect(0, i, 256, 1)
    }

    grain(ctx, 116)
  })

  weave.wrapS = weave.wrapT = RepeatWrapping

  return new ShaderMaterial({
    uniforms: {
      weave: { value: weave },
      blue: { value: new Color(0x1655c6) },
      width: { value: halfWidth },
      lengthZ: { value: halfLength },
      line: { value: headSpot },
    },

    vertexShader: `
      varying vec2 cloth;
      void main() {
        cloth = (modelMatrix * vec4(position, 1.)).xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,

    fragmentShader: `
      uniform sampler2D weave;
      uniform vec3 blue;
      uniform float width, lengthZ, line;
      varying vec2 cloth;

      void main() {
        vec2 p = abs(cloth);
        float edge = min(width - p.x, lengthZ - p.y);
        float light = 1.11 - .59 * p.x * p.x - .14 * p.y * p.y;
        light += .085 * cos(cloth.y * 5.1) * cos(cloth.x * 3.2);
        light *= 1. - .45 * exp(-max(0., edge) * 35.);
        float nap = texture2D(weave, cloth * 5.).r - .24;
        vec3 color = blue * light * (1. + .61 * nap);

        float pixel = fwidth(cloth.y) + .00001;
        float chalk = 1. - smoothstep(.0, .00065 + pixel, abs(cloth.y - line));
        color += vec3(.13) * chalk * min(1., .001 / pixel);
        float spot = distance(cloth, vec2(0., -line));
        color *= .48 + .52 * smoothstep(.005, .007, spot);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  })
}

function slab(shape: Shape, height: number, bevel: number, material: MeshPhongMaterial) {
  const mesh = new Mesh(new ExtrudeGeometry(shape, {
    depth: height - 2 * bevel, bevelSegments: 3, bevelSize: bevel, bevelThickness: bevel, curveSegments: 28,
  }), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = bevel
  return mesh
}

function surround() {
  const x = halfWidth + 0.177
  const z = halfLength + 0.177
  const curve = 0.112
  const shape = new Shape()

  shape.moveTo(x, z - curve)
  shape.quadraticCurveTo(x, z, x - curve, z)
  shape.lineTo(-x + curve, z)
  shape.quadraticCurveTo(-x, z, -x, z - curve)
  shape.lineTo(-x, -z + curve)
  shape.quadraticCurveTo(-x, -z, -x + curve, -z)
  shape.lineTo(x - curve, -z)
  shape.quadraticCurveTo(x, -z, x, -z + curve)
  shape.closePath()

  // The inner perimeter follows the exposed arc of each pocket before
  // continuing along the straight back of the next cushion.
  const cut = new Path()
  for (const i of [4, 5, 2, 1, 0, 3]) {
    const p = pockets[i]!
    const arc = Math.atan2(Math.sign(p.z), Math.sign(p.x))
    const extra = Math.acos((halfWidth + 0.052 - Math.abs(p.x)) / p.lip)
    const span = p.z ? Math.PI / 4 + extra : extra
    cut.absarc(p.x, p.z, p.lip, arc - span, arc + span, false)
  }

  cut.closePath()
  shape.holes.push(cut)
  return shape
}

export function buildTable() {
  const table = new Group()
  const wood = timber()
  const walnut = new MeshPhongMaterial({ map: wood, color: 0x986e5b, shininess: 54, specular: 0x735c4c })
  const leather = new MeshPhongMaterial({ color: 0x23191a, specular: 0x4a4040, shininess: 28 })
  const brass = new MeshPhongMaterial({ color: 0xc78d45, specular: 0xffda9b, shininess: 59 })
  const ivory = new MeshPhongMaterial({ color: 0xfff0cc, specular: 0xead39a })
  const rubber = new MeshPhongMaterial({ color: 0x1249ac, specular: 0x061130, shininess: 14 })
  const dark = new MeshBasicMaterial({ color: 0x09070a, side: DoubleSide })

  const bed = new Shape()
  const width = halfWidth + 0.11
  const length = halfLength + 0.11
  bed.moveTo(-width, -length)
  bed.lineTo(width, -length)
  bed.lineTo(width, length)
  bed.lineTo(-width, length)
  bed.closePath()

  for (const pocket of pockets) {
    const hole = new Path()
    hole.absarc(pocket.x, -pocket.z, pocket.lip, 0, Math.PI * 2, false)
    bed.holes.push(hole)

    const cup = new Mesh(new CylinderGeometry(pocket.lip, 0.048, 0.18, 48), dark)
    cup.position.set(pocket.x, -0.09, pocket.z)
    table.add(cup)
  }

  const felt = new Mesh(new ShapeGeometry(bed, 40), cloth())
  felt.rotation.x = -Math.PI / 2
  table.add(felt, slab(surround(), railHeight, 0.003, leather))

  const rail = new RoundedBoxGeometry(1, 1, 1, 3, 0.035)
  const diamond = new BoxGeometry(0.011, 0.001, 0.011)

  for (const points of cushions) {
    const shape = new Shape()
    for (const [i, point] of points.entries()) {
      if (i === 0) shape.moveTo(point.x, -point.z)
      else shape.lineTo(point.x, -point.z)
    }
    shape.closePath()

    const a = points[1]!
    const b = points[2]!
    const long = a.x === b.x
    const bumper = slab(shape, 0.046, 0.002, rubber)

    // Recess the foot of the rubber under the nose. The impact edge stays
    // aligned with the simulation at the height of the ball centre.
    const vertices = bumper.geometry.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) {
      const height = vertices.getZ(i) + bumper.position.y
      const recess = Math.max(0, radius - height) * 0.63
      const value = long ? vertices.getX(i) : vertices.getY(i)
      const limit = (long ? halfWidth : halfLength) + recess
      const adjusted = Math.sign(value) * Math.max(Math.abs(value), limit)

      if (long) vertices.setX(i, adjusted)
      else vertices.setY(i, adjusted)
    }
    bumper.geometry.computeVertexNormals()
    table.add(bumper)

    const x = long ? a.x + Math.sign(a.x) * 0.116 : 0
    const z = long ? Math.sign(a.z) * halfWidth : a.z + Math.sign(a.z) * 0.116
    const group = new Group()
    group.position.set(x, 0, z)
    group.rotation.y = long ? 0 : Math.PI / 2

    const cap = new Mesh(rail, walnut)
    cap.scale.set(0.115, 0.033, 1.095)
    cap.position.y = railHeight - 0.014
    group.add(cap)

    for (const sign of [-1, 1]) {
      const trim = new Mesh(rail, brass)
      trim.scale.set(0.0021, 0.002, 1.067)
      trim.position.set(sign * 0.044, railHeight + 0.002, 0)
      group.add(trim)
    }

    for (const n of [-1, 0, 1]) {
      const inlay = new Mesh(diamond, ivory)
      inlay.position.set(0, railHeight + 0.0027, n * halfWidth / 2)
      inlay.rotation.y = Math.PI / 4
      group.add(inlay)
    }

    table.add(group)
  }

  const frame = slab(surround(), 0.238, 0.004, walnut)
  frame.position.y -= 0.238
  table.add(frame)

  const leg = new CylinderGeometry(0.113, 0.084, 0.636, 20)
  for (const x of [-0.58, 0.58]) {
    for (const z of [-1.06, 1.06]) {
      const foot = new Mesh(leg, walnut)
      foot.position.set(x, -0.5, z)
      table.add(foot)
    }
  }

  return table
}

export function buildCue() {
  const shaft = new Group()
  const maple = new MeshPhongMaterial({ map: timber(true), specular: 0xe2ba87, shininess: 72 })
  const ferrule = new MeshPhongMaterial({ color: 0xffefd1, shininess: 42 })
  const butt = new MeshPhongMaterial({ color: 0x301615, specular: 0xbba984, shininess: 98 })
  const ring = new MeshPhongMaterial({ color: 0xcda052, specular: 0xffce6c, shininess: 50 })
  const tip = new MeshPhongMaterial({ color: 0x39718c })

  function section(material: MeshPhongMaterial, start: number, end: number, r1: number, r2 = r1) {
    const piece = new Mesh(new CylinderGeometry(r2, r1, end - start, 40), material)
    piece.position.y = (start + end) / 2
    shaft.add(piece)
  }

  section(tip, 0, 0.004, 0.0054, 0.0062)
  section(ferrule, 0.004, 0.022, 0.0062, 0.00625)
  section(maple, 0.022, 0.714, 0.00625, 0.0108)
  section(butt, 0.714, 0.738, 0.0108)
  section(ring, 0.738, 0.749, 0.0108)
  section(butt, 0.749, 1.426, 0.0108, radius * 0.55)
  section(ring, 1.426, 1.434, radius * 0.55)
  section(butt, 1.434, 1.47, radius * 0.55)

  return shaft
}
