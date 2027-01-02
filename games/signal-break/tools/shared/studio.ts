import type { MapId } from '../../src/maps/index.ts'
import type { Quality } from '../../src/render/quality.ts'
import type { Team } from '../../src/simulation/fighter.ts'
import { openPage } from './chrome.ts'
import { project } from './paths.ts'

type Page = typeof import('./page.ts')
type Result<K extends keyof Page> = Awaited<ReturnType<Page[K]>>

interface Options {
  // The folder of the game in this or another checkout.
  root?: string
  quality?: Quality
  side?: Team
  width?: number
  height?: number
}

// The real renderer with one map, in a browser without the player's settings.
export async function openStudio(map: MapId, { root = project, quality = 'high', side = 'attacker', ...size }: Options = {}) {
  const { page, errors, warnings, close } = await openPage(root, size)
  // Runs one of the functions of page.ts there.
  const call = <K extends keyof Page>(name: K, ...args: Parameters<Page[K]>) => page.evaluate(async ({ name, args }) => {
    const url = '/tools/shared/page.ts', tools: Record<string, (...args: unknown[]) => unknown> = await import(url)
    return tools[name]!(...args)
  }, { name, args: args as unknown[] }) as Promise<Result<K>>
  await call('open', map, quality, side)
  // What the browser complained about, without repetitions.
  return { call, messages: () => [...new Set([...errors, ...warnings])], close }
}
