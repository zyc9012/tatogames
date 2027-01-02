import { existsSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

// The folder of the game, and that of the repository.
export const project = resolve(import.meta.dirname, '../..')
export const repository = resolve(project, '../..')

// npm runs the tools in the folder of the game, not where the command was given.
export const given = (path: string) => resolve(process.env.INIT_CWD ?? '.', path)

// The folder of the game in another checkout of the repository.
export function checkout(path: string) {
  const root = join(given(path), relative(repository, project))
  if (!existsSync(join(root, 'tools/shared'))) throw new Error(`There are no tools in ${root}`)
  return root
}
