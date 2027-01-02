import type { Group, PerspectiveCamera, Scene, Texture } from 'three'
import type { Solid } from './geometry.ts'
import type { Daylight } from '../render/sun.ts'

export interface Scenic {
  group: Group
  // Depth-only copies that High draws before shading.
  occluders: Group
  // Blocks that hide what lies behind them, if the map's solids are too small.
  bulk?: readonly Solid[]
  // The height of the picture in pixels, and the share of its dust to draw.
  resize(height: number, motes: number): void
  // `armed` is the time at which the disruptor was armed, if it was.
  animate(time: number, reduced: boolean, armed?: number): void
}

// A map's loaded art. Its light is compiled into the materials, so every
// view needs a freshly loaded stage.
export interface Stage {
  // Textures that the weapons and hands share with the map.
  materials: { machining: Texture, weave: Texture }
  sky: Texture
  light(world: Scene): Daylight
  build(): Scenic
  mirror(world: Scene, held: Scene, camera: PerspectiveCamera): void
  // Frame the shot behind the main menu.
  frame(camera: PerspectiveCamera): void
}
