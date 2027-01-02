import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isMapId, mapIds } from '../../src/maps/index.ts'
import { openPage } from '../shared/chrome.ts'
import { project as root } from '../shared/paths.ts'

const blender = process.env.BLENDER ?? (process.platform === 'darwin'
  ? '/Applications/Blender.app/Contents/MacOS/Blender' : 'blender')
const map = chosenMap()
const lighting = `assets/maps/${map}/lighting`
const work = mkdtempSync(join(tmpdir(), `${map}-lights-`))

// AVIF as YCbCr is off by up to one step after decoding. Plain RGB comes back
// exactly, which slopes and faint light need. The shades of the vertices hold
// flags, so they stay lossless.
const formats = { ycc: ['-d', '8', '--cicp', '1/13/6'], rgb: ['-d', '10', '--cicp', '1/13/0'] }
type Store = [format: keyof typeof formats, quality: number] | 'lossless'
const files = {
  light: ['ycc', 74], slope: ['rgb', 24], probes: ['ycc', 60], shades: 'lossless', specular: ['ycc', 63],
} satisfies Record<string, Store>
const outputs: string[] = []

function store(name: string, how: Store) {
  const from = join(work, `${name}.png`)
  const file = `${name}.${how === 'lossless' ? 'webp' : 'avif'}`
  if (how === 'lossless') execFileSync('cwebp', ['-quiet', '-z', '9', '-o', join(work, file), from], { stdio: 'inherit' })
  else execFileSync('avifenc', ['-q', String(how[1]), '-s', '3', '-y', '444', '-r', 'full', ...formats[how[0]], from, join(work, file)])
  outputs.push(file)
}

function chosenMap() {
  const id = process.argv[2] ?? 'emberhalt'
  if (isMapId(id)) return id
  throw new Error(`Usage: npm run bake -w @tatogames/signal-break -- [${mapIds.join(' | ')}]`)
}

async function render(stage: 'survey' | 'reflections') {
  const { page, errors, close } = await openPage(root)
  try {
    // Reflect the new diffuse bake before publishing any of its images.
    if (stage === 'reflections') {
      for (const name of outputs) await page.route(`**/${lighting}/${name}*`, route => route.fulfill({ path: join(work, name) }))
    }
    const [download, metadata] = await Promise.all([
      page.waitForEvent('download', { timeout: 240000 }),
      page.evaluate(async ({ stage, map }) => {
        const url = `/tools/lighting/${stage}.ts`
        if (stage === 'survey') {
          const tool: typeof import('./survey.ts') = await import(url)
          return tool.survey(map)
        }
        const tool: typeof import('./reflections.ts') = await import(url)
        return tool.capture(map)
      }, { stage, map }),
    ])
    if (errors.length) throw new Error(errors.join('\n'))
    await download.saveAs(join(work, stage === 'survey' ? 'scene.bin' : 'specular.png'))
    if (metadata) writeFileSync(join(work, 'scene.json'), JSON.stringify(metadata))
    return metadata
  } finally {
    await close()
  }
}

try {
  const scene = await render('survey')
  if (!scene) throw new Error('The survey returned no scene')
  // Blender cannot read AVIF.
  execFileSync('avifdec', [join(root, scene.panorama), join(work, 'sky.png')])
  execFileSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1',
    '--python', join(import.meta.dirname, 'trace.py'), '--', work], { stdio: 'inherit' })
  const { specular, ...light } = files
  for (const [name, how] of Object.entries(light)) store(name, how)
  await render('reflections')
  store('specular', specular)
  mkdirSync(join(root, lighting), { recursive: true })
  for (const file of outputs) copyFileSync(join(work, file), join(root, lighting, file))
  // The tests rebuild the scene and notice when it no longer fits its bake.
  writeFileSync(join(root, lighting, 'signature.txt'), `${scene.signature}\n`)
  console.log(`Rebuilt ${map} lighting:`, outputs.join(', '))
} finally {
  rmSync(work, { recursive: true, force: true })
}
