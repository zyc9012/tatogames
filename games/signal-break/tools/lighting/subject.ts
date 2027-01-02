import type { Scene, WebGLRenderer } from 'three'
import type { Extent } from '../../src/maps/extent.ts'
import type { Fabric, Lamp } from '../../src/maps/fabric.ts'
import type { Point, Solid } from '../../src/maps/geometry.ts'
import type { Scenic } from '../../src/maps/stage.ts'
import type { Probe } from '../../src/render/reflections.ts'
import type { Daylight } from '../../src/render/sun.ts'

// What the baker has to know about a map.
export interface Subject {
  solids: readonly Solid[]
  sunlight: Point
  probes: readonly Probe[]
  // Where its light probes stand, unless it fits the square of the first maps.
  extent?: Extent
  // Irradiance that the light map can store, and the radiance of a lit pane.
  lightRange: number
  glow: number
  // How much the visible sky counts, and irradiance that fills the shade.
  sky: number
  // The share of the sky's colour that its light keeps. A deep blue sky
  // would turn everything below it blue.
  pale?: number
  fill: readonly [number, number, number]
  sun: { color: number, strength: number }
  town(): Promise<{
    fabric: Fabric
    lamps: readonly Lamp[]
    // Path of the sky image within the project.
    panorama: string
  }>
  // The finished map with the diffuse bake that was just made.
  stage(world: Scene, renderer: WebGLRenderer): Promise<{ light: Daylight, scenery: Scenic }>
}
