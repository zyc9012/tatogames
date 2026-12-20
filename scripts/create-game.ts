import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { gameId, type Game } from './catalog.ts'

const id = process.argv[2]

if (!id || !gameId.test(id) || id === 'platform' || process.argv.length !== 3) {
  throw new Error('Usage: npm run create-game -- <kebab-case-id> (platform is reserved)')
}

const folder = join('games', id)

// Never merge a scaffold into an existing game.
mkdirSync(folder)
mkdirSync(join(folder, 'src'))

function json(name: string, data: object) {
  writeFileSync(join(folder, name), JSON.stringify(data, null, 2) + '\n')
}

json('package.json', {
  name: `@tatogames/${id}`,
  version: '0.1.0',
  private: true,
  type: 'module',

  scripts: {
    typecheck: 'tsc --noEmit',

    build: 'npm run typecheck && vite build --base ./',
  },

  dependencies: { '@tatogames/platform': '*' },
})

json('tsconfig.json', {
  extends: '../../tsconfig.base.json',
  compilerOptions: { rootDir: './src', outDir: './dist' },
  include: ['src'],
})

json('game.json', {
  id,
  title: { zh: '新游戏', en: 'Untitled game' },
  description: { zh: '开发中', en: 'In development' },
  category: 'arcade',
  controls: ['keyboard'],
  cover: 'cover.webp',
  published: false,
} satisfies Game)

writeFileSync(join(folder, 'index.html'), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>TatoGames</title>
  </head>
  <body>
    <a href="../../">TatoGames</a>
    <h1></h1>
    <script type="module" src="./src/main.ts"></script>
  </body>
</html>
`)

writeFileSync(join(folder, 'src/main.ts'), `import { preferredLanguage, rememberGame } from '@tatogames/platform'
import { id, title } from '../game.json'

const language = preferredLanguage()
document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
document.title = title[language]
document.querySelector('h1')!.textContent = title[language]
document.querySelector('a')!.textContent = language === 'zh' ? '返回大厅' : 'Back to games'
rememberGame(id)
`)

console.log(`Created ${folder} as an unpublished game. Run npm install, then npm run dev -- ${id}.`)
