import type { WebGLRenderer } from 'three'
import type { MapId } from './index.ts'
import type { Stage } from './stage.ts'

// Each map's scene and art are a separate chunk, fetched when it is chosen.
export const stages: Record<MapId, () => Promise<{ load: (renderer: WebGLRenderer) => Promise<Stage> }>> = {
  emberhalt: () => import('./emberhalt/stage.ts'),
  ashglaze: () => import('./ashglaze/stage.ts'),
  mistweir: () => import('./mistweir/stage.ts'),
  rimewell: () => import('./rimewell/stage.ts'),
}
