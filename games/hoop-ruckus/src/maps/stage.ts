import type { Group, InstancedMesh, Material, Mesh, Object3D, Texture, Vector3 } from 'three'

import type { Particles, Shockwaves } from '../render/effects.ts'
import { shapes } from '../render/veil.ts'
import type { Cue, Match } from '../simulation/match.ts'
import type { Ring } from './boards.ts'
import type { Crowd } from './crowd.ts'

export interface Lighting {
  sun: { color: number; intensity: number; direction: Vector3 }
  // Light from above, light bounced off the floor, and how much of both.
  ambient: readonly [sky: number, ground: number, intensity: number]
  fog: readonly [color: number, near: number, far: number]
  // How strongly the sky itself lights things.
  environment: number
  exposure: number
}

// What a court may use to answer an event.
export interface Effects {
  particles: Particles
  waves: Shockwaves
  shake: (amount: number) => void
  cheer: (amount: number) => void
}

// Everything on screen that belongs to one court.
export interface Stage {
  group: Group
  // Also drawn on its own to light the scene.
  sky: Object3D
  light: Lighting
  crowd: Crowd
  // Indexed by hoop ID, wherever each one is hanging.
  rings: readonly Ring[]
  // Without a match, as on the main menu, the court is at rest.
  update: (match: Match | null, clock: number, dt: number, effects: Effects) => void
  // Answers events that only this court has.
  react?: (cue: Cue, match: Match, effects: Effects) => void
  // Radians the floor leans about its long axis, positive when +x is lower.
  lean?: () => number
  // Scales every light, for courts that can go dark.
  dim?: () => number
}

// Frees everything a court put on the graphics card.
export function dispose({ group }: Stage) {
  group.traverse(item => {
    const { geometry, material } = item as Partial<Mesh>
    geometry?.dispose()
    // Where its copies stand is kept apart from the geometry.
    if ((item as Partial<InstancedMesh>).isInstancedMesh) (item as InstancedMesh).dispose()
    for (const paint of ([] as Material[]).concat(material ?? [], item.customDepthMaterial ?? [], shapes.get(item) ?? [])) {
      for (const value of Object.values(paint)) if ((value as Texture | null)?.isTexture) (value as Texture).dispose()
      paint.dispose()
    }
  })
}
