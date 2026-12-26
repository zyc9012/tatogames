import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'

import { buildFigure } from '../src/render/figure.ts'
import { poseFor, type Motion } from '../src/render/poses.ts'
import { Rig } from '../src/render/rig.ts'
import { level } from '../src/render/skeleton.ts'
import { roster } from '../src/simulation/roster.ts'

const rest: Motion = {
  action: 'free', attack: 'shove', t: 0, length: 1, crouched: false, speed: 0, running: false, stride: 0, clock: 0, airborne: false, rising: false,
  holding: false, guarding: false, cannonball: false, stairs: false, whirling: false, riding: false, pinned: false, carrying: false, mood: 'none', passed: 9,
}

function soles({ figure: { bones, build } }: Rig) {
  return [bones.footL, bones.footR].flatMap(foot => [0.1, -0.045].map(forward =>
    new Vector3(0, -level.ankle * build.height, forward * build.height).applyMatrix4(foot.matrixWorld).y))
}

test('every build keeps a foot on the floor while standing, guarding and running', () => {
  for (const traits of Object.values(roster)) {
    const rig = new Rig(buildFigure(traits, null))

    for (const motion of [rest, { ...rest, guarding: true }, ...[0, 1, 2, 3, 4, 5].map(stride => ({ ...rest, speed: 6, running: true, stride })), { ...rest, speed: 4, stride: 2 }]) {
      rig.snap(poseFor(motion))
      rig.place(2, 0, -1, 0.7)
      assert.ok(Math.abs(Math.min(...soles(rig))) < 1e-6)
    }
  }
})

test('the dribbling hand meets the ball wherever the player faces', () => {
  const rig = new Rig(buildFigure(roster.sable, null))
  for (const facing of [0, 1.2, Math.PI, -2]) {
    rig.snap(poseFor({ ...rest, holding: true }))
    rig.place(-3, 0, 2, facing)

    const ball = { x: -3 + Math.sin(facing) * 0.32 - Math.cos(facing) * 0.36, y: 0.98, z: 2 + Math.cos(facing) * 0.32 + Math.sin(facing) * 0.36 }
    rig.reach('R', ball, 10)
    const palm = new Vector3(0, -0.05 * roster.sable.height, 0).applyMatrix4(rig.figure.bones.handR.matrixWorld)
    assert.ok(palm.distanceTo(new Vector3(ball.x, ball.y, ball.z)) < 0.03)
  }
})
