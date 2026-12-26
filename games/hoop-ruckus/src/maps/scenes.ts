import type { CourtId } from '../simulation/roster.ts'
import type { Stage } from './stage.ts'

// Each court's scene is its own chunk, fetched when somebody picks it.
export const scenes: Record<CourtId, () => Promise<{ build: () => Stage }>> = {
  lido: () => import('./lido/scene.ts'),
  pontoon: () => import('./pontoon/scene.ts'),
  roof: () => import('./roof/scene.ts'),
  roundhouse: () => import('./roundhouse/scene.ts'),
  glasshouse: () => import('./glasshouse/scene.ts'),
  library: () => import('./library/scene.ts'),
  playhouse: () => import('./playhouse/scene.ts'),
  loft: () => import('./loft/scene.ts'),
}
