import { deepStrictEqual } from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { words } from '../src/ui/locale.ts'
import { repository } from './shared/paths.ts'

// Goes through the production build like a player: from the lobby into the game,
// its settings and keys, a match with a break, back to the menu and to the lobby.
// It does so in both languages and below a folder, as on other hosts. Run
// `npm run build` first, then `npm run walkthrough -w @tatogames/signal-break`.
const site = join(repository, 'dist')
if (!existsSync(join(site, 'games/signal-break/index.html'))) throw new Error('Run npm run build first')
const types: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gz': 'application/gzip', '.m4a': 'audio/mp4', '.wasm': 'application/wasm',
}
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
  let file = join(site, path.replace(/^\/folder/, ''))
  if (file.startsWith(site) && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!path.startsWith('/folder/') || !file.startsWith(site) || !existsSync(file)) return void response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
})
await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
const address = server.address()
if (!address || typeof address === 'string') throw new Error('Unable to start the server')
const lobby = `http://127.0.0.1:${address.port}/folder/`

let steps = 0
function check(what: string, actual: unknown, expected: unknown) {
  deepStrictEqual(actual, expected, `${what}: ${JSON.stringify(actual)} instead of ${JSON.stringify(expected)}`)
  steps++
}

async function walk(page: Page, language: 'en' | 'zh') {
  const t = words[language], other = language === 'en' ? 'zh' : 'en'
  const text = (selector: string) => page.locator(selector).first().textContent().then(text => text?.trim())
  const ready = () => page.waitForFunction(() => {
    const start = document.querySelector<HTMLButtonElement>('#start')
    return start && !start.disabled && start.offsetParent
  }, null, { timeout: 120_000 })
  const state = (name: string) => page.waitForFunction(name => document.body.dataset.state === name, name)
  const open = (dialog: string) => page.evaluate(id => document.querySelector<HTMLDialogElement>(id)!.open, dialog)
  // What the game does by itself when the player turns to another window.
  const leaveWindow = () => page.evaluate(() => window.dispatchEvent(new Event('blur')))

  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  await page.goto(lobby, { waitUntil: 'networkidle' })
  check('engines and models that the lobby loads', requests.filter(url => /three|phaser|\.glb|\.ktx2/.test(url)), [])
  await page.click('a[href*="signal-break"]')
  await ready()
  check('first map', await text('#menu-title'), t.emberhalt)

  await page.click('header [data-opens="settings"]')
  await page.locator('input[name="quality"][value="high"]').check({ force: true })
  check('resolution is fixed on High', await page.locator('#pixel-cap').isDisabled(), true)
  await page.locator('input[name="quality"][value="balanced"]').check({ force: true })
  await page.selectOption('#frame-limit', '120')
  await page.click('#settings .languages button:not([aria-pressed="true"])')
  check('other language', await text('#settings-title'), words[other].settings)
  await page.click('#settings .languages button:not([aria-pressed="true"])')
  await page.keyboard.press('Escape')
  check('Escape closes the settings', await open('#settings'), false)
  await page.click('header [data-opens="keys"]')
  check('keys have texts', await page.evaluate(() => [...document.querySelectorAll('#key-list dd, #key-list h3')]
    .every(item => item.textContent?.trim())), true)
  await page.click('#keys form button')

  await page.click('#defender')
  await page.selectOption('#wins-required', '5')
  check('side switch', await text('#side-hint'), t.switchAfter.replace('{n}', '4'))
  await page.locator('#maps input[value="mistweir"]').check({ force: true })
  check('title follows the map', await text('#menu-title'), t.mistweir)
  await ready()
  check('menu fits its window', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)

  await page.click('#start')
  await state('playing')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1200)
  await leaveWindow()
  await state('paused')
  check('pause', [await text('#pause-title'), await text('#ally-side')], [t.paused, t.defender])
  await page.click('#resume')
  await state('playing')
  await page.waitForTimeout(300)
  await leaveWindow()
  await page.click('#rematch')
  check('asks before it restarts', await open('#confirm'), true)
  await page.click('#confirm form button:last-child')
  await page.click('#leave')
  await page.click('#abandon')
  await ready()
  check('back in the menu', await text('#menu-title'), t.mistweir)

  await page.click('#mode')
  await page.click('#modes button:last-child')
  check('other mode', await text('#start'), t.tourStart)
  await page.click('#start')
  await state('playing')
  await page.reload()
  await ready()
  check('kept after a reload', [await text('#menu-title'), await text('#start'), await page.inputValue('#frame-limit')],
    [t.mistweir, t.tourStart, '120'])
  await page.click('header a')
  await page.waitForURL(lobby)
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const language of ['en', 'zh'] as const) {
    // Every context has a storage of its own.
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: language === 'zh' ? 'zh-CN' : 'en' })
    const page = await context.newPage(), messages: string[] = []
    page.on('pageerror', error => messages.push(error.message))
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) messages.push(message.text()) })
    page.on('response', response => { if (response.status() >= 400) messages.push(`${response.status()} ${response.url()}`) })
    await walk(page, language)
    check(`messages in ${language}`, messages, [])
    await context.close()
  }
  console.log(`${steps} checks passed`)
} finally {
  await browser.close()
  server.close()
}
