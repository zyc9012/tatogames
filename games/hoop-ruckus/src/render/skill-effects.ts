import {
  BoxGeometry, CircleGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, TorusGeometry, type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import type { Match } from '../simulation/match.ts'
import { leapAt } from '../simulation/moves.ts'
import type { SkillId } from '../simulation/roster.ts'
import { Assembly } from './assembly.ts'
import { loft } from './sculpt.ts'
import { Surface } from './surface.ts'

// The color a ball trails for each skill that shoots it.
export const trails: Partial<Record<SkillId, number>> = {
  rivet: 0xff7a1f, creeper: 0x7ed957, overdue: 0xf6ead2, encore: 0xffd75e, bigbell: 0xe0a35a, spincycle: 0xbfe9ff,
}

const treads = 6
const covers = [0x96324f, 0x2f6f73, 0xe9c46a, 0x3d4a7a, 0xd9825b, 0x5f8f57]

function sack() {
  const bag = new Assembly()
  bag.add(loft([
    { y: 0, rx: 0.12 }, { y: 0.03, rx: 0.29 }, { y: 0.24, rx: 0.33 }, { y: 0.46, rx: 0.24 }, { y: 0.56, rx: 0.1 }, { y: 0.62, rx: 0.13 }, { y: 0.66, rx: 0.02 },
  ], 18, 3), 0xc7a877)
  bag.add(new TorusGeometry(0.105, 0.025, 8, 18), 0x6d4c33, { y: 0.56, pitch: Math.PI / 2 })
  bag.add(new BoxGeometry(0.03, 0.16, 0.3), 0x8e2f2f, { x: 0.3, y: 0.24 })
  return bag.build(0.9)
}

// Clock marks around someone who has been slowed down.
function dial() {
  const parts: BufferGeometry[] = [new RingGeometry(0.62, 0.66, 40)]
  for (let i = 0; i < 12; i++) parts.push(new RingGeometry(i % 3 ? 0.53 : 0.46, 0.6, 1, 1, i * Math.PI / 6 - 0.05, 0.1))
  return new Mesh(mergeGeometries(parts).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffb27a, transparent: true, opacity: 0.85, depthWrite: false }))
}

// The parts of a skill that are neither the ball, a player nor a burst of specks.
export class SkillEffects {
  readonly group = new Group()
  private bags = [0, 1].map(() => {
    const bag = sack()
    const shadow = new Mesh(new CircleGeometry(1, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x1b0f14, transparent: true, opacity: 0.66, depthWrite: false }))
    shadow.position.y = 0.022
    this.group.add(bag, shadow)
    return { bag, shadow }
  })
  private books = Array.from({ length: treads }, (_, i) => {
    const book = new Mesh(new BoxGeometry(0.62, 0.1, 0.44), new Surface({ color: covers[i % covers.length]!, roughness: 0.7 }))
    book.castShadow = true
    this.group.add(book)
    return book
  })
  private dials = [0, 1].map(() => {
    const mesh = dial()
    this.group.add(mesh)
    return mesh
  })

  update(match: Match, clock: number) {
    this.bags.forEach(({ bag, shadow }, i) => {
      const drop = match.bags[i]
      bag.visible = shadow.visible = !!drop
      if (!drop) return
      bag.position.set(drop.x, drop.left * 13, drop.z)
      bag.rotation.y = i * 2 + drop.left * 3
      shadow.position.x = drop.x
      shadow.position.z = drop.z
      shadow.scale.setScalar(0.95 - drop.left * 0.75)
    })

    // Each step waits under the foot that is about to land on it, then drops away.
    const climber = match.players.find(player => player.leap?.stairs)
    this.books.forEach((book, i) => {
      const share = (i + 0.6) / treads
      const now = climber ? climber.t / climber.leap!.seconds : 0
      book.visible = !!climber && now > share - 0.3 && now < share + 0.28
      if (!climber || !book.visible) return
      const at = leapAt(climber, climber.leap!, share)
      const late = Math.max(0, now - share)
      book.position.set(at.x, Math.max(0.06, at.y - 0.06 - late * late * 22), at.z)
      book.rotation.set(late * 2, climber.facing, 0)
      book.scale.setScalar(Math.min(1, (now - share + 0.3) * 9))
    })

    const slowed = match.players.filter(player => match.dragged(player))
    this.dials.forEach((mesh, i) => {
      const player = slowed[i]
      mesh.visible = !!player
      if (!player) return
      mesh.position.set(player.x, 0.028, player.z)
      mesh.rotation.y = clock * 0.9
    })
  }

  hide() {
    for (const child of this.group.children) child.visible = false
  }
}
