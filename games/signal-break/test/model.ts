import { readFile } from 'node:fs/promises'
import type { TestContext } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { Texture } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const directories = {
  'arms.glb': 'characters',
  'usp.glb': 'weapons',
  'desert-eagle.glb': 'weapons',
  'ak-47.glb': 'weapons',
  'm4a4.glb': 'weapons',
  'awp.glb': 'weapons',
  'knife.glb': 'weapons',
  'disruptor.glb': 'weapons',
  'grenades.glb': 'weapons',
  'attacker.glb': 'characters',
  'defender.glb': 'characters',
}

export async function loadAsset(file: keyof typeof directories) {
  const data = gunzipSync(await readFile(new URL(`../assets/${directories[file]}/${file}.gz`, import.meta.url)))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  // Node has no image decoder. Keep the real mesh and material properties.
  for (const name of ['EXT_texture_webp', 'EXT_texture_avif']) loader.register(() => ({ name, loadTexture: async () => new Texture() }))
  return loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')
}

export async function loadModel(file: keyof typeof directories) {
  return (await loadAsset(file)).scene
}

// Only the auxiliary decals need a canvas; use the real flame textures and poses.
const decals = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, beginPath() {}, lineTo() {}, fill() {} }

export function mockCanvas(context: TestContext, ctx: object = decals) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const document = { createElement: () => ({ getContext: () => ctx }) }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: document })
  context.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original)
    else Reflect.deleteProperty(globalThis, 'document')
  })
}
