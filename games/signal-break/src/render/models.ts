import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

// Models are stored with gzip, which takes a quarter off their geometry. Some
// servers announce that, and then the browser has already undone it.
export async function loadModel(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`)
  const data = await response.arrayBuffer()
  const packed = new Uint8Array(data)[0] === 0x1f
  const model = packed ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
  return loader.parseAsync(await model, '')
}
