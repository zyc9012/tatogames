import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Language } from '@tatogames/platform'

export const gameId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const categories = ['arcade', 'action', 'casual', 'puzzle', 'strategy'] as const
const controls = ['keyboard', 'touch', 'mouse'] as const

export interface Game {
  id: string
  title: Record<Language, string>
  description: Record<Language, string>
  category: typeof categories[number]
  controls: (typeof controls[number])[]
  cover: string
  published: boolean
}

function localized(value: unknown) {
  return value && typeof value === 'object' &&
    'zh' in value && typeof value.zh === 'string' && value.zh.trim() &&
    'en' in value && typeof value.en === 'string' && value.en.trim()
}

function validate(data: unknown, id: string): asserts data is Game {
  const fail = (field: string) => new Error(`Invalid ${field} in games/${id}/game.json`)
  if (!data || typeof data !== 'object' || !('id' in data) || data.id !== id || !gameId.test(id)) throw fail('id')
  if (!('published' in data) || typeof data.published !== 'boolean') throw fail('published')
  if (!('title' in data) || !localized(data.title)) throw fail('title (zh / en)')
  if (!('description' in data) || !localized(data.description)) throw fail('description (zh / en)')

  if (!('category' in data) || !categories.some(category => category === data.category)) throw fail('category')
  if (!('controls' in data) || !Array.isArray(data.controls) || !data.controls.length ||
    !data.controls.every(control => controls.includes(control))) throw fail('controls')

  if (!('cover' in data) || typeof data.cover !== 'string' ||
    !/^[\w-]+\.(png|webp|jpe?g|svg)$/.test(data.cover)) throw fail('cover filename')
}

export function catalog(directory = 'games'): Game[] {
  const games: Game[] = []

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue

    const folder = join(directory, entry.name)
    const file = join(folder, 'game.json')
    let game: unknown

    try {
      game = JSON.parse(readFileSync(file, 'utf8'))
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      throw new Error(`Invalid JSON in ${file}`, { cause: error })
    }

    validate(game, entry.name)
    if (!game.published) continue

    for (const asset of ['index.html', game.cover]) {
      const path = join(folder, asset)
      if (!statSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error(`Missing game file: ${path}`)
    }

    games.push(game)
  }

  return games.sort((a, b) => a.id.localeCompare(b.id, 'en'))
}
