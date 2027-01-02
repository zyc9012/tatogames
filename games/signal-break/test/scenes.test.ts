import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'

import { Box3, Color, DoubleSide, Mesh, MeshStandardMaterial, Ray, Raycaster, Texture, Triangle, Vector3 } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { letters } from '../src/maps/ashglaze/extras.ts'
import { finishNames as ashFinishes, type Skins as AshSkins } from '../src/maps/ashglaze/finishes.ts'
import * as ash from '../src/maps/ashglaze/layout.ts'
import { Kit as AshKit } from '../src/maps/ashglaze/kit.ts'
import { hour as evening } from '../src/maps/ashglaze/lighting.ts'
import { playbook } from '../src/maps/ashglaze/orders.ts'
import { probes as ashProbes } from '../src/maps/ashglaze/probes.ts'
import { town } from '../src/maps/ashglaze/scene.ts'
import { lightRange } from '../src/maps/bakes.ts'
import { choices } from '../src/maps/choices.ts'
import { finishNames as haltFinishes, type Skins as HaltSkins } from '../src/maps/emberhalt/finishes.ts'
import * as halt from '../src/maps/emberhalt/layout.ts'
import { hour as morning } from '../src/maps/emberhalt/lighting.ts'
import { marks as boards } from '../src/maps/emberhalt/marks.ts'
import { probes as haltProbes } from '../src/maps/emberhalt/probes.ts'
import { station as halted } from '../src/maps/emberhalt/scene.ts'
import type { Frame } from '../src/maps/fabric.ts'
import { closestPoint, topAt } from '../src/maps/geometry.ts'
import { Kit, piecesOf, type Pieces } from '../src/maps/kit.ts'
import { levels } from '../src/maps/index.ts'
import { finishNames as weirFinishes, type Skins as WeirSkins } from '../src/maps/mistweir/finishes.ts'
import * as weir from '../src/maps/mistweir/layout.ts'
import { hour as afternoon } from '../src/maps/mistweir/lighting.ts'
import { marks } from '../src/maps/mistweir/marks.ts'
import { probes as weirProbes } from '../src/maps/mistweir/probes.ts'
import { station } from '../src/maps/mistweir/scene.ts'
import { finishNames as wellFinishes, type Skins as WellSkins } from '../src/maps/rimewell/finishes.ts'
import * as well from '../src/maps/rimewell/layout.ts'
import { hour as dawn } from '../src/maps/rimewell/lighting.ts'
import { marks as signs } from '../src/maps/rimewell/marks.ts'
import { crust } from '../src/maps/rimewell/plan.ts'
import { probes as wellProbes } from '../src/maps/rimewell/probes.ts'
import { works } from '../src/maps/rimewell/scene.ts'
import { layerTextures } from '../src/render/layers.ts'
import { captureSheet, probeIndex } from '../src/render/reflections.ts'
import { trace } from '../src/simulation/collision.ts'
import { mockCanvas } from './model.ts'

// The maps whose light is traced over their finished scene.
const scenes = {
  emberhalt: {
    finishes: haltFinishes as readonly string[], hour: morning, solids: halt.solids, props: halt.props, probes: haltProbes,
    build(skins: object, pieces: Pieces) {
      return { ...halted(skins as HaltSkins, pieces), signs: boards }
    },
  },
  ashglaze: {
    finishes: ashFinishes as readonly string[], hour: evening, solids: ash.solids, props: ash.props, probes: ashProbes,
    build(skins: object, pieces: Pieces) {
      const { fabric, lamps, fronts } = town(skins as AshSkins, pieces)
      return { fabric, lamps, signs: () => letters(fronts) }
    },
  },
  mistweir: {
    finishes: weirFinishes as readonly string[], hour: afternoon, solids: weir.solids, props: weir.props, probes: weirProbes,
    build(skins: object, pieces: Pieces) {
      const { fabric, lamps, kit } = station(skins as WeirSkins, pieces)
      return { fabric, lamps, signs: () => marks(kit) }
    },
  },
  rimewell: {
    finishes: wellFinishes as readonly string[], hour: dawn, solids: well.solids, props: well.props, probes: wellProbes,
    storey: crust + .1,
    build(skins: object, pieces: Pieces) {
      return { ...works(skins as WellSkins, pieces), signs }
    },
  },
}
type Id = keyof typeof scenes
const ids = Object.keys(scenes) as Id[]

async function build(id: Id) {
  const { buffer, byteOffset, byteLength } = gunzipSync(readFileSync(new URL('../assets/props/kit.glb.gz', import.meta.url)))
  const kit = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer, '')
  const plain = (name: string) => Object.assign(new MeshStandardMaterial(), { name })
  const [sheet, trim] = [plain('sheet'), plain('trim')]
  const skins = Object.fromEntries([
    ...scenes[id].finishes.map((name, layer) => [name, { sheet, trim, tile: 2, coat: { layer, rough: .8 } }]),
    ...['iron', 'glass', 'view', 'glow', 'bulb', 'glaze', 'cloth', 'paint', 'prop', 'leaf', 'foliage', 'canopy'].map(name => {
      const material = plain(name)
      return [name, { sheet: material, trim: material, tile: 1 }]
    }),
  ])
  return scenes[id].build(skins, piecesOf(kit.scene))
}

for (const id of ids) test(`the baked light of ${id} was made for this exact scene`, async () => {
  const { fabric, lamps } = await build(id)
  fabric.pack()
  const baked = readFileSync(new URL(`../assets/maps/${id}/lighting/signature.txt`, import.meta.url), 'utf8').trim()
  assert.equal(fabric.signature(scenes[id].hour.sunlight, lamps), baked, `Run npm run bake -w @tatogames/signal-break -- ${id}`)
  assert.ok(lamps.every(({ at, color }) => Number.isFinite(at.x + at.y + at.z) && color.every(c => c >= 0)))
})

// The part of a convex face that lies over another one in the same plane.
function overlap(face: readonly Vector3[], over: readonly Vector3[], normal: Vector3) {
  let part = [...face]
  for (const [i, from] of over.entries()) {
    const inward = normal.clone().cross(over[(i + 1) % over.length]!.clone().sub(from))
    const side = (p: Vector3) => p.clone().sub(from).dot(inward)
    part = part.flatMap((p, k) => {
      const q = part[(k + 1) % part.length]!
      const [a, b] = [side(p), side(q)]
      return [...a >= 0 ? [p] : [], ...a * b < 0 ? [p.clone().lerp(q, a / (a - b))] : []]
    })
  }
  return part
}

for (const id of ids) test(`no two broad faces of ${id} show in one plane, where they would flicker`, async () => {
  const { fabric } = await build(id)
  const faces = fabric.charts.map(({ corners: [a, b, c, d] }) => {
    const normal = b.clone().sub(a).cross(c.clone().add(d).sub(a).sub(a)).normalize()
    return { points: c.equals(d) ? [a, b, c] : [a, b, d, c], normal, offset: normal.dot(a) }
  }).sort((p, q) => p.offset - q.offset)
  const buried = (p: Vector3) => scenes[id].solids.some(s => s.surface === 'building' && !s.diagonal &&
    p.x > s.x0 && p.x < s.x1 && p.y > s.bottom && p.y < s.top && p.z > s.z0 && p.z < s.z1)

  for (const [i, p] of faces.entries()) {
    for (let k = i + 1; k < faces.length && faces[k]!.offset - p.offset < .003; k++) {
      const q = faces[k]!
      if (p.normal.dot(q.normal) < .9999) continue
      const part = overlap(p.points, q.points, p.normal)
      const [origin, ...rest] = part
      const area = rest.slice(1).reduce((sum, v, j) => sum + new Triangle(origin, rest[j]!, v).getArea(), 0)
      if (area < .005) continue
      const middle = part.reduce((sum, v) => sum.add(v), new Vector3()).divideScalar(part.length)
      assert.ok(buried(middle.clone().addScaledVector(p.normal, .03)),
        `${area.toFixed(2)} m² at ${middle.toArray().map(v => v.toFixed(2)).join(', ')}`)
    }
  }
})

// From an eye to what it looks at. Each of them once saw the back of something,
// which is to say right through it.
type Place = readonly [x: number, y: number, z: number]
const looks: Record<Id, Record<string, readonly [eye: Place, target: Place]>> = {
  emberhalt: {
    'the house at the lake': [[108.32, 2.26, 35.2], [103, 1.5, 18]],
    'the coping of the street': [[52.83, 1.71, 45.79], [53.58, 1.89, 45.58]],
  },
  ashglaze: {
    'the raised court': [[34.2, 2, 72.6], [33.44, .5, 74.2]],
    'the ground above the pit': [[94.18, 7.14, 96.53], [97, 5.6, 104]],
    'the dome of the kiln': [[56.8, 4.61, 13.9], [57, 8, 13.6]],
  },
  mistweir: {
    'the gallery of the winches': [[101.5, 4.01, 40], [97.2, 9.6, 35.5]],
    'the end of the plates': [[68.68, 5.46, 78.8], [69.17, 5.46, 79.05]],
  },
  rimewell: {
    'the ramp house': [[75.5, 7.61, 31.5], [84.85, 3.6, 20]],
    'the shade of a lamp': [[109.35, 1.61, 72.9], [109.35, 3.45, 73.36]],
  },
}
for (const id of ids) test(`nobody looks through the walls and roofs of ${id} from behind`, async () => {
  const { group } = (await build(id)).fabric.finish(), ray = new Raycaster()
  group.traverse(mesh => { if (mesh instanceof Mesh) mesh.material.side = DoubleSide })
  for (const [what, [eye, target]] of Object.entries(looks[id])) {
    const from = new Vector3(...eye), way = new Vector3(...target).sub(from).normalize()
    ray.set(from, way)
    // Leaves show from both sides.
    const hit = ray.intersectObject(group).find(({ object }) => object instanceof Mesh && object.material.name !== 'leaf')
    assert.ok(hit && hit.face!.normal.dot(way) < 0, `One sees through ${what}`)
  }
})

for (const id of ids.filter(id => id !== 'emberhalt')) test(`no lamp of ${id} floats or sticks in something`, async context => {
  const lamps: { at: Vector3, hook: Vector3, size: number }[] = []
  // Leave them out of the scene that they are held against.
  context.mock.method(AshKit.prototype, 'lantern', (x: number, y: number, z: number, hook: number | undefined, _: number, size = .2) =>
    lamps.push({ at: new Vector3(x, y, z), hook: new Vector3(x, hook ?? y - 1.07 * size, z), size }))
  context.mock.method(Kit.prototype, 'pendant', (x: number, ceiling: number, z: number, _: number, scale = .62) =>
    lamps.push({ at: new Vector3(x, ceiling - 1.1 * scale, z), hook: new Vector3(x, ceiling, z), size: .25 * scale }))
  context.mock.method(Kit.prototype, 'sconce', (f: Frame, u: number, y: number) =>
    lamps.push({ at: f.at(u, y, .16), hook: f.at(u, y, 0), size: .07 }))
  const { fabric } = await build(id)
  assert.ok(lamps.length > 20)

  const zones = lamps.map(({ at, hook }) => new Box3().setFromPoints([at, hook]).expandByScalar(.3))
  const near = lamps.map((): { face: Triangle, soft: boolean }[] => []), box = new Box3(), triangle = new Triangle()
  fabric.finish().group.traverse(mesh => {
    if (!(mesh instanceof Mesh) || !mesh.geometry.index) return
    const { index, attributes: { position } } = mesh.geometry, soft = ['leaf', 'cloth'].includes(mesh.material.name)
    for (let i = 0; i < index.count; i += 3) {
      triangle.setFromAttributeAndIndices(position, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      box.setFromPoints([triangle.a, triangle.b, triangle.c])
      for (const [k, zone] of zones.entries()) if (zone.intersectsBox(box)) near[k]!.push({ face: triangle.clone(), soft })
    }
  })
  for (const [k, { at, hook, size }] of lamps.entries()) {
    const gap = (p: Vector3, faces = near[k]!) => Math.min(...faces.map(({ face }) => face.closestPointToPoint(p, new Vector3()).distanceTo(p)))
    // A hook may also be hidden in what holds it.
    const below = new Ray(hook.clone().setY(hook.y - .15), new Vector3(0, 1, 0)), hit = new Vector3()
    const held = gap(hook) < .05 ||
      near[k]!.some(({ face: { a, b, c } }) => (below.intersectTriangle(a, b, c, false, hit)?.y ?? Infinity) < hook.y + .1)
    const place = at.toArray().map(v => v.toFixed(2)).join(', ')
    assert.ok(held, `Nothing holds the lamp at ${place}`)
    // Leaves and garlands may touch it.
    assert.ok(gap(at, near[k]!.filter(f => !f.soft)) > .9 * size, `Something is in the way of the lamp at ${place}`)
  }
})

for (const id of ids) test(`the signs of ${id} lie flat on their walls and on the ground`, async context => {
  mockCanvas(context, new Proxy({}, { get: () => () => {}, set: () => true }))
  const signs = (await build(id)).signs()
  signs.updateMatrixWorld()
  assert.ok(signs.children.length > 6)
  for (const mesh of signs.children) {
    assert.ok(mesh instanceof Mesh)
    const out = new Vector3(0, 0, 1).transformDirection(mesh.matrixWorld)
    // The rings on the ground are round and leave the corners empty.
    const reach = mesh.geometry.parameters.width * (out.y > .9 ? .32 : .45)
    for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const p = new Vector3(u * reach, v * reach, .5).applyMatrix4(mesh.matrixWorld)
      const gap = (trace(scenes[id].solids, p, out.clone().negate())?.distance ?? Infinity) - .5
      assert.ok(gap > 0 && gap < .03, `${gap.toFixed(2)} m between a letter and its wall at ${p.toArray().map(n => n.toFixed(1))}`)
    }
  }
})

test('courses of brick at Ashglaze lie level, also where the street below them slopes', async () => {
  const bricks = new Set([ashFinishes.indexOf('greybrick'), ashFinishes.indexOf('glazed')])
  const { fabric } = await build('ashglaze')
  let edges = 0
  fabric.finish().group.traverse(mesh => {
    if (!(mesh instanceof Mesh) || !mesh.geometry.hasAttribute('uv2')) return
    const { index, attributes: { position, normal, uv, surface } } = mesh.geometry
    for (let i = 0; i < index.count; i++) {
      const [a, b] = [index.getX(i), index.getX(i % 3 < 2 ? i + 1 : i - 2)]
      if (!bricks.has(Math.round(255 * surface.getW(a))) || Math.abs(normal.getY(a)) > .01) continue
      edges++
      // Every finish repeats after two metres here.
      assert.ok(Math.abs((position.getY(b) - position.getY(a)) / 2 - (uv.getY(b) - uv.getY(a))) < .001)
    }
  })
  assert.ok(edges > 100)
})

for (const id of ids) test(`shots at ${id} hit a prop where it is drawn and pass where it is open`, async () => {
  const { props, solids } = scenes[id]
  // Look a little past each outline for whatever is drawn there.
  const areas = props.map(({ solid: s }) => ({
    box: new Box3(new Vector3(s.x0 - .05, s.bottom - .02, s.z0 - .05), new Vector3(s.x1 + .05, s.top + .05, s.z1 + .05)),
    drawn: [] as Triangle[],
  }))
  const { fabric } = await build(id)
  const bounds = new Box3()
  const triangle = new Triangle()
  fabric.finish().group.traverse(mesh => {
    if (!(mesh instanceof Mesh) || !mesh.material.name) return
    const { index, attributes: { position, surface } } = mesh.geometry
    for (let i = 0; i < index.count; i += 3) {
      // Leaves that sway stop nothing.
      if (mesh.material.name === 'leaf' && surface.getY(index.getX(i))) continue
      triangle.setFromAttributeAndIndices(position, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      bounds.setFromPoints([triangle.a, triangle.b, triangle.c])
      for (const { box, drawn } of areas) if (box.intersectsBox(bounds)) drawn.push(triangle.clone())
    }
  })

  const { between } = choices(3, 1)
  const point = new Vector3()
  const nearest = new Vector3()
  const total = { hits: 0, air: 0, missed: 0 }
  for (const [i, { box, drawn }] of areas.entries()) {
    const count = { hits: 0, air: 0, missed: 0 }
    for (let k = 0; k < 60; k++) {
      // From the height of a soldier's eyes to any point in the outline.
      const [turn, away] = [between(0, 2 * Math.PI), between(2.5, 5.5)]
      const eye = box.getCenter(new Vector3()).add(new Vector3(Math.cos(turn) * away, 0, Math.sin(turn) * away))
        .setY(box.min.y + between(.9, 1.7))
      const target = new Vector3(between(box.min.x, box.max.x), between(box.min.y, box.max.y), between(box.min.z, box.max.z))
      const ray = new Ray(eye, target.sub(eye).normalize())
      if (!ray.intersectBox(box, point)) continue
      ray.origin.copy(point)

      const seen = Math.min(Infinity, ...drawn.flatMap(({ a, b, c }) => {
        const hit = ray.intersectTriangle(a, b, c, false, point)
        return hit && box.containsPoint(hit) ? hit.distanceTo(ray.origin) : []
      }))
      const wall = trace(solids, ray.origin, ray.direction)
      const stop = wall && box.containsPoint(ray.at(wall.distance, point)) ? wall.distance : Infinity
      if (stop < Infinity) count.hits++
      if (stop > seen + .3) count.missed++
      // Shots that graze an edge may stop early, but not clear of everything drawn.
      if (seen > stop + .12) {
        ray.at(stop, point)
        if (drawn.every(t => t.closestPointToPoint(point, nearest).distanceTo(point) > .06)) count.air++
      }
    }
    const { kind, solid, models } = props[i]!
    assert.ok(count.air <= 3 + .3 * count.hits,
      `${count.air} of ${count.hits} hits on ${models?.[0]?.name ?? kind} at ${solid.x0.toFixed(1)}, ${solid.z0.toFixed(1)} are in the air`)
    for (const key of ['hits', 'air', 'missed'] as const) total[key] += count[key]
  }
  assert.ok(total.air < .06 * total.hits && total.missed < .1 * total.hits, JSON.stringify(total))
})

test('soldiers at Ashglaze stand out: sunlight reaches most posts and no timber is near black', async () => {
  const { attacks, defenses, cover, relief } = playbook
  const posts = [...attacks.flat().flatMap(a => a.approaches), ...defenses.flat(), ...cover.a, ...cover.b, relief.a, relief.b]
  const { solids } = ash
  const chests = posts.map(({ at }) => ({ ...at, y: at.y + 1.4 }))
  const outdoors = chests.filter(p => !trace(solids, p, { x: 0, y: 1, z: 0 }))
  const { sunlight } = evening
  const length = Math.hypot(sunlight.x, sunlight.y, sunlight.z)
  const toSun = { x: sunlight.x / length, y: sunlight.y / length, z: sunlight.z / length }
  const sunny = outdoors.filter(p => !trace(solids, p, toSun)).length / outdoors.length
  assert.ok(sunny > .5, `${(100 * sunny).toFixed()} % in the sun`)

  // The paint of all broad boards and planks, weighted by their area.
  const { fabric } = await build('ashglaze')
  fabric.pack()
  const wood = new Set([ashFinishes.indexOf('plank'), ashFinishes.indexOf('board')])
  const triangle = new Triangle()
  const paint = new Color()
  let area = 0
  let light = 0
  fabric.finish().group.traverse(mesh => {
    if (!(mesh instanceof Mesh) || !mesh.geometry.hasAttribute('uv2')) return
    const { index, attributes: { position, color, surface } } = mesh.geometry
    for (let i = 0; i < index.count; i += 3) {
      if (!wood.has(Math.round(255 * surface.getW(index.getX(i))))) continue
      triangle.setFromAttributeAndIndices(position, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      const { r, g, b } = paint.fromBufferAttribute(color, index.getX(i))
      area += triangle.getArea()
      light += triangle.getArea() * (.2126 * r + .7152 * g + .0722 * b)
    }
  })
  assert.ok(area > 500 && light / area > .45, `${area.toFixed()} m² of timber reflect ${(light / area).toFixed(2)} of its texture`)
})

for (const id of ids) test(`nobody at ${id} walks through anything that is drawn`, async () => {
  const { fabric } = await build(id)
  const { group } = fabric.finish()
  const squares = new Map<string, [t: Triangle, low: number, high: number][]>()
  group.traverse(mesh => {
    if (!(mesh instanceof Mesh) || ['leaf', 'foliage', 'cloth'].includes(mesh.material.name)) return
    const { index, attributes: { position } } = mesh.geometry
    for (let i = 0; i < index.count; i += 3) {
      const t = new Triangle().setFromAttributeAndIndices(position, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      const { min, max } = new Box3().setFromPoints([t.a, t.b, t.c])
      for (let x = Math.floor(min.x); x <= max.x; x++) for (let z = Math.floor(min.z); z <= max.z; z++) {
        const list = squares.get(`${x},${z}`)
        if (list) list.push([t, min.y, max.y])
        else squares.set(`${x},${z}`, [[t, min.y, max.y]])
      }
    }
  })

  const { solids, spawns, navigation } = levels[id]
  const map = navigation(), reached = new Set([map['nearest'](spawns.attacker)!])
  for (const c of reached) for (const n of c.neighbors) reached.add(n)
  const ladders = solids.filter(s => s.facing), ray = new Ray(), hit = new Vector3()
  for (const c of reached) for (const n of c.neighbors) {
    // Each pair once, and only steps on foot. One leaves a ladder between its stiles.
    const length = Math.hypot(n.x - c.x, n.y - c.y, n.z - c.z)
    if (n.key < c.key || length > .6 || ladders.some(l => Math.hypot(l.x0 - c.x, l.z0 - c.z) < 1.2)) continue
    for (const height of [.5, 1.1]) {
      const y = c.y + height
      ray.origin.set(c.x, y, c.z)
      ray.direction.set(n.x - c.x, n.y - c.y, n.z - c.z).divideScalar(length)
      for (const [t, low, high] of squares.get(`${Math.floor(c.x)},${Math.floor(c.z)}`) ?? []) {
        if (high < y - .3 || low > y + .3) continue
        const met = ray.intersectTriangle(t.a, t.b, t.c, false, hit)
        assert.ok(!met || met.distanceTo(ray.origin) > length, `Something stands in the way at ${hit.toArray().map(v => v.toFixed(2))}`)
      }
    }
  }
})

for (const id of ids) test(`no lamp at ${id} burns out the wall beside it`, async () => {
  const { lamps } = await build(id)
  const { solids } = scenes[id]
  const ways = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as const
  for (const { at, color, facing } of lamps) {
    // Embers may redden the brick around them.
    if (color[2] < .5 * color[0]) continue
    for (const [x, y, z] of ways) {
      const wall = trace(solids, at, { x, y, z })
      if (!wall) continue
      const share = facing ? Math.max(0, facing.x * x + facing.y * y + facing.z * z) : 1
      const light = share * Math.max(...color) / wall.distance ** 2
      // The light map cannot hold more. The sun gives 3.8, the shade about 2.
      assert.ok(light < lightRange,
        `${light.toFixed(1)} on a wall ${wall.distance.toFixed(2)} m from ${at.toArray().map(v => v.toFixed(1))}`)
    }
  }
})

for (const id of ids) test(`every reflection at ${id} is captured in the open and fits the index and a WebP image`, () => {
  const { probes, solids, storey } = { storey: undefined, ...scenes[id] }
  assert.doesNotThrow(() => probeIndex(probes, storey))
  for (const { eye, bounds } of probes) {
    assert.ok(bounds.containsPoint(eye), JSON.stringify(eye))
    for (const s of solids) {
      const near = closestPoint(s, eye.x, eye.z)
      const gap = Math.hypot(near.x - eye.x, near.z - eye.z, Math.max(s.bottom - eye.y, eye.y - topAt(s, near.x, near.z), 0))
      assert.ok(gap > .25, `${JSON.stringify(eye)} is ${gap.toFixed(2)} m from ${s.surface}`)
    }
  }
  const sheet = captureSheet(probes.length)
  assert.ok(sheet.width < 16384 && sheet.height < 16384)
})

test('the stacked finishes can be uploaded again after a lost context', context => {
  let shade = 0
  mockCanvas(context, {
    setTransform() {},
    drawImage(image: { shade: number }) { shade = image.shade },
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(shade) }),
  })
  const maps = [40, 90].map(shade => Object.assign(new Texture(), { image: { shade } }))
  const { colour, relief } = layerTextures(maps, maps)

  for (const [array, channels] of [[colour, 4], [relief, 2]] as const) {
    for (let upload = 0; upload < 2; upload++) {
      const { data, width, height, depth } = array.image
      assert.equal(data?.length, width * height * depth * channels)
      assert.deepEqual([data?.at(0), data?.at(-1)], [40, 90])
      array.onUpdate?.(array)
    }
  }
})
