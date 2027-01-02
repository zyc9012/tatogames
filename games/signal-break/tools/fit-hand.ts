import { Euler, MathUtils } from 'three'
import { loadModel } from '../test/model.ts'
import { distanceTo } from './hands/distance.ts'
import { loadGlove } from './hands/glove.ts'
import { grips, planned } from './hands/grips.ts'
import { solver } from './hands/solver.ts'

const usage = `Lays a gloved hand round a piece of gear, so that the fingers touch it and nothing
goes into it. Prints the numbers for src/render/hands/holds.ts.

  npm run fit-hand -w @tatogames/signal-break -- <grip>...

Describe a new grip in tools/hands/grips.ts first. There are: ${Object.keys(grips).join(', ')}`

const names = process.argv.slice(2)
if (!names.length || names.some(name => !Object.hasOwn(grips, name))) {
  console.error(usage)
  process.exit(1)
}
const glove = await loadGlove()
for (const name of names) {
  const plan = grips[name]!, model = await loadModel(plan.model)
  model.updateMatrixWorld(true)
  const hand = solver(glove, distanceTo(plan.parts.map(part => {
    const mesh = model.getObjectByName(part)
    if (!mesh) throw new Error(`${plan.model} has no ${part}`)
    return mesh
  })), planned(plan)), fit = hand.solve(260), { deepest, part, gaps } = hand.measure(fit)

  const { x, y, z } = new Euler().setFromQuaternion(fit.turn, 'XYZ'), [cx, cy, cz] = plan.fromCentre ? plan.centre : [0, 0, 0]
  const hold = [fit.wrist.x - cx, fit.wrist.y - cy, fit.wrist.z - cz, ...[x, y, z].map(MathUtils.radToDeg)].map(v => +v.toFixed(1))
  console.log(`${name}: [${[...hold, ...fit.bends.map(Math.round)].map(v => v || 0).join(', ')}],`)
  const tips = gaps.map(([digit, gap]) => `${digit} ${gap.toFixed(1)}`).join(', ')
  console.log(`  deepest ${(-deepest).toFixed(1)} mm${part && ` at ${part}`}; fingertips off by ${tips}`)
}
