import {
  Box3, Color, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, Vector3,
  type Group, type Object3D, type Texture, type WebGLRenderer,
} from 'three'
import type { Item } from '../simulation/economy.ts'
import type { WeaponName } from '../simulation/firearm.ts'
import { grenades } from '../simulation/grenades.ts'
import { worldGun } from './pickups.ts'

// Render the actual equipment once on the loading canvas, before View sets
// its playing resolution. The shop never needs a second WebGL context.
export function catalog(renderer: WebGLRenderer, sky: Texture, weapons: ReadonlyMap<WeaponName, Group>, belt: Group) {
  const clear = renderer.getClearColor(new Color())
  const alpha = renderer.getClearAlpha()
  const pictures = new Map<Item, HTMLCanvasElement>()
  const scene = new Scene()
  scene.background = new Color(0x112532)
  scene.environment = sky
  scene.environmentIntensity = 1.45
  const key = new DirectionalLight(0xffedcd, 3.2)
  key.position.set(2, 3, -1)
  scene.add(key, new HemisphereLight(0xdbedff, 0xffdaa7, 1.6))
  const camera = new OrthographicCamera(-1.6, 1.6, .5, -.5, .01, 5)
  camera.position.set(2, .33, .31)
  camera.lookAt(0, 0, 0)
  renderer.setDrawingBufferSize(512, 160, 1)

  function draw(item: Item, model: Object3D) {
    const bounds = new Box3().setFromObject(model, true)
    const size = bounds.getSize(new Vector3())
    bounds.getCenter(model.position).negate()
    camera.zoom = .85 / Math.max(size.y + .16 * size.x, size.z / 3.2)
    camera.updateProjectionMatrix()
    scene.add(model)
    renderer.render(scene, camera)
    scene.remove(model)

    const image = document.createElement('canvas')
    image.setAttribute('aria-hidden', 'true')
    image.width = 512
    image.height = 160
    image.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
    pictures.set(item, image)
  }

  for (const [name, model] of weapons) {
    if (name !== 'USP') draw(name, worldGun(model))
  }
  for (const kind of grenades) {
    const model = belt.getObjectByName(kind)!.clone()
    model.position.set(0, 0, 0)
    // Lean them over, which shows them larger in the wide picture.
    model.rotation.set(.98, .5, .12, 'XYZ')
    draw(kind, model)
  }
  // The next clear can precede the world's background setup.
  renderer.setClearColor(clear, alpha)
  return pictures
}
