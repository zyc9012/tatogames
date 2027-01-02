import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BoxGeometry, DirectionalLight, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene,
  SkinnedMesh, Sphere, Sprite, Vector3,
} from 'three'

import { block, doorLeaf, split } from '../src/maps/geometry.ts'
import { solids } from '../src/maps/emberhalt/layout.ts'
import { hour } from '../src/maps/emberhalt/lighting.ts'
import { m } from '../src/maps/emberhalt/plan.ts'
import { sunShadows } from '../src/render/sun.ts'
import { visibility } from '../src/render/visibility.ts'
import { trace } from '../src/simulation/collision.ts'

const wall = block('building', -2, -5.5, 2, -5, -3, 4)

test('a batch stays visible for a single exposed instance, including after a turn or zoom in place', () => {
  const camera = new PerspectiveCamera(69, 16 / 9, .048, 295)
  camera.position.y = 1.6
  const batch = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2)
  batch.static = true
  batch.setMatrixAt(0, new Matrix4().makeTranslation(0, 1, -12))
  batch.setMatrixAt(1, new Matrix4().makeTranslation(8, 1, -12))
  const view = visibility([wall], new Group().add(batch))
  function visible(fov: number, yaw = 0) {
    camera.fov = fov
    camera.rotation.y = yaw
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    view.update(camera)
    return batch.layers.test(camera.layers)
  }

  assert.ok(visible(69))
  assert.ok(!visible(15))
  assert.ok(visible(15, -.6))
  assert.ok(!visible(15))
  camera.position.z = -6
  assert.ok(visible(15))
})

test('open beams stop shots without hiding what is behind the gaps between them', () => {
  const camera = new PerspectiveCamera(69, 16 / 9, .048, 295)
  camera.position.y = 1.6
  camera.updateMatrixWorld()
  const prop = new Mesh(new BoxGeometry())
  prop.static = true
  prop.position.set(0, 1, -12)
  const { x0, z0, x1, z1, bottom, top } = wall
  for (const [solid, shown] of [[wall, false], [block('beam', x0, z0, x1, z1, bottom, top), true]] as const) {
    visibility([solid], new Group().add(prop)).update(camera)
    assert.equal(prop.layers.test(camera.layers), shown)
    assert.ok(trace([solid], camera.position, { x: 0, y: 0, z: -1 }))
  }

  // What only keeps bodies out is not there for either of them.
  const limit = { ...wall, open: true } as const
  visibility([limit], new Group().add(prop)).update(camera)
  assert.ok(prop.layers.test(camera.layers) && !trace([limit], camera.position, { x: 0, y: 0, z: -1 }))
})

test('a small sidestep can reveal a sliver of a prop without leaving the cached eye cell', () => {
  const camera = new PerspectiveCamera(69, 16 / 9, .048, 295)
  const prop = new Mesh(new BoxGeometry(.08, .08, .08))
  prop.static = true
  prop.position.set(3.64, 1.6, -10)
  const view = visibility([wall], new Group().add(prop))
  function visible(x: number) {
    camera.position.set(x, 1.6, 0)
    camera.updateMatrixWorld()
    view.update(camera)
    return prop.layers.test(camera.layers)
  }

  // At x=0 even the right edge is blocked. At x=.39 it projects past x=2.
  assert.ok(visible(0) && visible(.39))
  assert.ok(!visible(-1))
})

test('moving bodies and protruding guns are tested separately without hiding shadows or markers', () => {
  const scene = new Scene()
  const shadows = sunShadows(scene, 8192, hour.sunlight)
  const sun = scene.children.find(light => light instanceof DirectionalLight)!
  const camera = new PerspectiveCamera(69, 16 / 9, .048, 295)
  camera.position.y = 1.6
  camera.updateMatrixWorld()
  const skin = new SkinnedMesh()
  skin.boundingSphere = new Sphere(new Vector3(0, 1, 0), 1.55)
  skin.castShadow = true
  const gun = new Mesh(new BoxGeometry(1.2, .2, .2))
  const flash = new Sprite()
  const model = new Group().add(skin, gun, flash)
  const view = visibility([wall], new Group())
  view.update(camera)

  function move(x: number) {
    model.position.set(x, 0, -10)
    model.updateMatrixWorld()
    view.actor(model)
  }
  move(0)
  assert.ok(!skin.layers.test(camera.layers) && !gun.layers.test(camera.layers))
  assert.ok(skin.visible && skin.castShadow && flash.layers.test(camera.layers))
  assert.ok(skin.layers.test(sun.shadow.camera.layers) && skin.layers.test(shadows.nearSun.camera.layers))

  // The receiver centre is behind the wall but the tip clears the corner.
  gun.position.set(3.7, 1.4, 0)
  move(0)
  assert.ok(gun.layers.test(camera.layers) && !skin.layers.test(camera.layers))
  move(3)
  assert.ok(skin.layers.test(camera.layers))
  move(0)
  assert.ok(!skin.layers.test(camera.layers))
})

test('the bridge separates floors, while the B window, angled leaves and cut corners remain open', () => {
  const camera = new PerspectiveCamera(69, 16 / 9, .048, 295)
  const prop = new Mesh(new BoxGeometry(.16, .16, .16))
  function visible(view: ReturnType<typeof visibility>, eye: Vector3, point: Vector3) {
    camera.position.copy(eye)
    camera.lookAt(point)
    camera.updateMatrixWorld()
    prop.position.copy(point)
    prop.updateMatrixWorld()
    view.update(camera)
    view.actor(prop)
    return prop.layers.test(camera.layers)
  }

  const port = visibility(solids, new Group())
  const deck = new Vector3(m(487), 5.21, m(155))
  assert.ok(!visible(port, new Vector3(m(487), 1.61, m(180)), deck))
  assert.ok(visible(port, new Vector3(m(487), 5.21, m(180)), deck))
  const window = (y: number) => visible(port, new Vector3(m(173), y, m(98)), new Vector3(m(221), y, m(98)))
  assert.ok(!window(2.6) && window(4.1))

  const leaf = doorLeaf(0, 0, 4, -4, .18, 0, 4)
  const [corner] = split(block('building', 0, -4, 4, 0, -3, 4), 'NW')
  const gap = visibility([leaf, corner], new Group())
  assert.ok(visible(gap, new Vector3(3, 1.6, 2), new Vector3(3, 1.6, -1)))
})
