import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh,
  MeshBasicMaterial, MeshPhongMaterial, Path, RepeatWrapping, ShaderMaterial, Shape, ShapeGeometry, Vector2, type Vector4,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

import { feltColor, grain, texture, timber } from './materials.ts'
import { batchProps, freezeProps } from './props.ts'
import { colours, spots } from './snooker-table.ts'
import { baulk, dRadius, headSpot, radius, railBack, type Table } from './table.ts'

function cloth(table: Table, guide: Vector4) {
  const { halfWidth, halfLength, snooker, pockets } = table
  const weave = texture(256, 256, ctx => {
    ctx.fillStyle = '#858585'
    ctx.fillRect(0, 0, 256, 256)
    for (let y = 0; y < 256; y += 2) {
      for (let x = y % 8 - 8; x < 256; x += 8) {
        ctx.fillStyle = '#696969'
        ctx.fillRect(x, y, 3, 1)
        ctx.fillStyle = '#a0a0a0'
        ctx.fillRect(x + 2, y + 1, 3, 1)
      }
    }
    grain(ctx, 94)
  })

  weave.wrapS = weave.wrapT = RepeatWrapping

  return new ShaderMaterial({
    uniforms: {
      weave: { value: weave },
      felt: { value: new Color(feltColor(snooker)) },
      guide: { value: guide },
      ballRadius: { value: table.radius },
      width: { value: halfWidth },
      lengthZ: { value: halfLength },
      corner: { value: new Vector2(pockets[5]!.x, pockets[5]!.z) },
      middle: { value: new Vector2(pockets[4]!.x, 0) },
      lips: { value: new Vector2(pockets[5]!.lip, pockets[4]!.lip) },
      line: { value: snooker ? baulk : headSpot },
      arc: { value: snooker ? dRadius : 0 },
      spots: { value: colours.map(id => new Vector2(spots[id].x, spots[id].z)) },
    },

    vertexShader: `
      varying vec2 cloth;
      void main() {
        cloth = (modelMatrix * vec4(position, 1.)).xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,

    fragmentShader: `
      uniform sampler2D weave;
      uniform vec3 felt;
      uniform vec4 guide;
      uniform float ballRadius;
      uniform float width, lengthZ, line, arc;
      uniform vec2 corner, middle, lips;
      uniform vec2 spots[6];
      varying vec2 cloth;

      void main() {
        vec2 p = abs(cloth);
        float edge = min(width - p.x, lengthZ - p.y);
        vec2 pool = p * vec2(.635 / width, 1.27 / lengthZ);
        float light = 1.16 - .81 * pool.x * pool.x - .17 * pool.y * pool.y;
        light += .085 * cos(pool.y * 7.8) * cos(pool.x * 3.2);
        float lip = min(distance(p, corner) - lips.x, distance(p, middle) - lips.y);
        light *= 1. - .58 * exp(-max(0., edge) * 33.);
        light *= .44 + .56 * smoothstep(0., .042, lip);

        vec3 eye = normalize(cameraPosition - vec3(cloth.x, 0., cloth.y));
        float nap = texture2D(weave, cloth * 5.6).r - .25;
        float fibers = texture2D(weave, cloth * vec2(1.45, .87)).r - .25;
        float sheen = pow(1. - abs(eye.y), 3.) * (.1 + .06 * eye.z);
        // The swept ball footprint in cloth metres, shaded under the weave
        // and shadows. A zero-length segment disables it.
        vec3 dye = felt;
        float span2 = dot(guide.zw, guide.zw);
        if (span2 > 0.) {
          vec2 delta = cloth - guide.xy;
          float t = clamp(dot(delta, guide.zw) / span2, 0., 1.);
          float edgeDistance = length(delta - t * guide.zw) - ballRadius;
          float aa = .5 * fwidth(edgeDistance) + .00001;
          float coverage = 1. - smoothstep(-aa, aa, edgeDistance);
          dye = mix(felt, vec3(.92, .98, .95), coverage * mix(.22, .14, t));
        }
        vec3 color = dye * light * (1. + sheen + .55 * nap + .22 * fibers);

        float pixel = fwidth(cloth.y) + .00001;
        float mark = abs(cloth.y - line);
        float chalk = (1. - smoothstep(.0, .00065 + pixel, mark)) * min(1., .001 / pixel);
        float spot = distance(cloth, vec2(0., -line));
        if (arc > 0.) {
          float ring = length(cloth - vec2(0., line)) - arc;
          float ringPixel = fwidth(ring) + .00001;
          chalk = 1. - smoothstep(.0009 - pixel, .0009 + pixel, mark);
          if (cloth.y >= line) {
            chalk = max(chalk, 1. - smoothstep(.0009 - ringPixel, .0009 + ringPixel, abs(ring)));
          }
          spot = distance(cloth, spots[0]);
          for (int i = 1; i < 6; ++i) spot = min(spot, distance(cloth, spots[i]));
        }
        color += vec3(arc > 0. ? .45 : .13) * chalk;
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

function surround({ halfWidth, halfLength, pockets }: Table) {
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
    const extra = Math.acos((halfWidth + railBack - Math.abs(p.x)) / p.lip)
    const span = p.z ? Math.PI / 4 + extra : extra
    cut.absarc(p.x, p.z, p.lip, arc - span, arc + span, false)
  }

  cut.closePath()
  shape.holes.push(cut)
  return shape
}

export function buildTable(layout: Table, guide: Vector4) {
  const { halfWidth, halfLength, radius, pockets, cushions, railHeight, snooker } = layout
  const table = new Group()
  const wood = timber()
  const walnut = new MeshPhongMaterial({ map: wood, color: 0xac8974, shininess: 77, specular: 0x997961 })
  const leather = new MeshPhongMaterial({ color: 0x23191a, specular: 0x4a4040, shininess: 28 })
  const brass = new MeshPhongMaterial({ color: 0xc78d45, specular: 0xffda9b, shininess: 59 })
  const ivory = new MeshPhongMaterial({ color: 0xfff0cc, specular: 0xead39a })
  const rubber = new MeshPhongMaterial({ color: feltColor(snooker), specular: 0x102232, shininess: 18 })
  const lining = texture(4, 128, ctx => {
    const shade = ctx.createLinearGradient(0, 0, 0, 128)
    shade.addColorStop(0, '#473333')
    shade.addColorStop(0.035, '#221619')
    shade.addColorStop(0.23, '#0e0a0d')
    shade.addColorStop(0.56, '#050408')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 4, 128)
  })
  const dark = new MeshBasicMaterial({ map: lining, side: DoubleSide })
  const cornerCup = new CylinderGeometry(pockets[0]!.lip, 0, 0.18, 48, 1, true)
  const middleCup = new CylinderGeometry(pockets[1]!.lip, 0, 0.18, 48, 1, true)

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

    const cup = new Mesh(pocket.z ? cornerCup : middleCup, dark)
    cup.position.set(pocket.x, -0.09, pocket.z)
    table.add(cup)
  }

  const felt = new Mesh(new ShapeGeometry(bed, 40), cloth(layout, guide))
  felt.rotation.x = -Math.PI / 2
  table.add(felt, slab(surround(layout), railHeight, 0.003, leather))

  const rail = new RoundedBoxGeometry(1, 1, 1, 2, 0.035)
  const strip = new BoxGeometry()
  const diamond = new BoxGeometry(0.011, 0.001, 0.011)

  for (const points of cushions) {
    const shape = new Shape()
    for (const [i, point] of points.entries()) {
      if (i === 0) shape.moveTo(point.x, -point.z)
      else shape.lineTo(point.x, -point.z)
    }
    shape.closePath()

    const a = points[points.length / 2 - 1]!
    const b = points[points.length / 2]!
    const long = a.x === b.x
    const bumper = slab(shape, railHeight - 0.004, 0.002, rubber)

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
    const z = long ? Math.sign(a.z) * halfLength / 2 : a.z + Math.sign(a.z) * 0.116
    const span = (long ? halfLength : 2 * halfWidth) - 0.175
    const group = new Group()
    group.position.set(x, 0, z)
    group.rotation.y = long ? 0 : Math.PI / 2

    const cap = new Mesh(rail, walnut)
    cap.scale.set(0.115, 0.033, span)
    cap.position.y = railHeight - 0.014
    group.add(cap)

    for (const sign of [-1, 1]) {
      const trim = new Mesh(strip, brass)
      trim.scale.set(0.0021, 0.002, span - 0.028)
      trim.position.set(sign * 0.044, railHeight + 0.002, 0)
      group.add(trim)
    }

    if (!snooker) for (const n of [-1, 0, 1]) {
      const inlay = new Mesh(diamond, ivory)
      inlay.position.set(0, railHeight + 0.0027, n * halfWidth / 2)
      inlay.rotation.y = Math.PI / 4
      group.add(inlay)
    }

    table.add(group)
  }

  const frame = slab(surround(layout), 0.238, 0.004, walnut)
  frame.position.y -= 0.238
  table.add(frame)

  const leg = new CylinderGeometry(0.113, 0.084, 0.636, 20)
  const legX = halfWidth - 0.055
  const legZ = halfLength - 0.21
  for (const x of [-legX, legX]) {
    for (const z of snooker ? [-legZ, -legZ / 3, legZ / 3, legZ] : [-legZ, legZ]) {
      const foot = new Mesh(leg, walnut)
      foot.position.set(x, -0.5, z)
      table.add(foot)
    }
  }

  return freezeProps(batchProps(table))
}

export function buildCue() {
  const shaft = new Group()
  const maple = new MeshPhongMaterial({ map: timber(true), specular: 0xe2ba87, shininess: 94 })
  const ferrule = new MeshPhongMaterial({ color: 0xffefd1, shininess: 42 })
  const butt = new MeshPhongMaterial({ map: timber(), color: 0x935447, specular: 0xbba984, shininess: 98 })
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
  section(butt, 0.714, 0.73, 0.0108)
  section(ring, 0.73, 0.734, 0.0108)
  section(ferrule, 0.734, 0.745, 0.0108)
  section(ring, 0.745, 0.749, 0.0108)
  section(butt, 0.749, 1.426, 0.0108, radius * 0.55)
  section(ring, 1.426, 1.434, radius * 0.55)
  section(butt, 1.434, 1.47, radius * 0.55)

  return shaft
}
