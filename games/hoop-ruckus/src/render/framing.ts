import { MathUtils } from 'three'

interface Point { x: number; y: number; z: number }

// Where the camera points along the court, half the width of the picture at mid-court and
// the height it looks at, all in metres, and from 0 to 1 how much it has turned from the
// ball to the people.
export interface Sweep { focus: number; span: number; height: number; regard: number }

// Metres from the camera to mid-court along its line of sight.
export const far = 18.8
// How far from mid-court the edge of the picture may reach, in metres, and how much further
// for somebody who is on their own at one end.
const halfPan = 12.6
const extraPan = 2

// Follows the play. Everybody a person plays stays on screen wherever the ball goes, and the
// picture widens to keep the ball in as well. Once the ball is too far off for that it turns
// to the people instead, and moves in on one who is hanging from a rim, where the crowd
// behind makes them hard to spot. A pointer on the page shows the way to the ball. Without
// a `last` one, it starts out where it would settle.
export function sweep(last: Sweep | null, people: readonly Point[], ball: Point, aspect: number, hanging: boolean, dt: number): Sweep {
  const { clamp, lerp, smoothstep } = MathUtils
  const portrait = aspect < 1
  const ease = (rate: number) => 1 - Math.exp(-rate * dt)
  // Nearer to the camera, and higher up, there is less room to the sides.
  const depth = ({ y, z }: Point) => (18.4 - 0.943 * z - 0.332 * y) / 19
  const back = Math.min(...[...people, ball].map(depth))
  const base = Math.max(portrait ? 4.9 : 6.4, far * Math.tan(MathUtils.degToRad(15.5)) * aspect)

  const [left, right] = people.length
    ? [Math.min(...people.map(({ x }) => x)), Math.max(...people.map(({ x }) => x))] : [ball.x, ball.x]
  const middle = (left + right) / 2
  const apart = smoothstep(Math.abs(ball.x - middle) / base, 0.85, 1.4)
  const regard = last ? last.regard + ((hanging ? 1 : apart) - last.regard) * ease(3.4) : 0

  const crowd = people.length > 1 ? ((right - left) / 2 + 1.4) / back : 0
  const all = people.length ? ((Math.max(right, ball.x) - Math.min(left, ball.x)) / 2 + 1.6) / back : 0
  const both = clamp(all, base, Math.max(crowd, base * (portrait ? 1.45 : 1.2)))
  const wide = lerp(both, Math.max(crowd, base * (hanging ? 0.7 : 1)), regard)
  // A redraw without any time passing is for a picture that has changed its shape.
  const span = last && dt ? last.span + (wide - last.span) * ease(2.6) : wide

  // Between these the camera can stand without losing anybody. The sides only cross while
  // the picture is still widening, and then it stays in the middle.
  const room = Math.max(0.5, span * back - 1)
  const hold = (at: number, share: number) => people.length
    ? clamp(at, Math.min(middle, right - room * share), Math.max(middle, left + room * share)) : at
  // Holds back so that neither end of the court runs off the screen.
  const limit = Math.max(0, halfPan + extraPan * regard - span)
  const pull = people.length ? 0.6 * (1 - regard) : 1
  const lean = clamp(hold(ball.x * pull + middle * (1 - pull), lerp(0.8, 0.45, regard)), -limit, limit)
  const from = last?.focus ?? 0

  // Moving in cuts off the top, so it looks up at whoever is climbing.
  const level = hanging ? 1.2 + 0.55 * people[0]!.y : 1.2
  const height = last ? last.height + (level - last.height) * ease(4.2) : level
  return { focus: hold(from + (lean - from) * ease(4.2), 1), span, height, regard }
}
