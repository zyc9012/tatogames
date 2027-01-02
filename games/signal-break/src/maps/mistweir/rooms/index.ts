import type { Kit } from '../details.ts'
import { climbing, crossing, relaying, watching } from './control.ts'
import { sleeping, washing } from './dormitory.ts'
import { cooking, serving } from './kitchens.ts'
import { gathering, welcoming } from './leisure.ts'
import { dressing, generating, mending } from './powerhouse.ts'

// What makes each room worth remembering. It hangs on a wall or below the
// ceiling or lies on furniture, and whatever stands on the floor is a prop
// with a body, so nothing here gets in anybody's way unseen.
export function interiors(kit: Kit) {
  for (const furnish of [sleeping, washing, cooking, welcoming, gathering, serving, climbing, watching, relaying, crossing, dressing,
    generating, mending])
    furnish(kit)
}
