import { Box3, Vector3 } from 'three'
import type { Probe } from '../../render/reflections.ts'
import { crust, duct, gallery, landing, mx, mz, pit, ring, terrace, tunnel, yard } from './plan.ts'

// Each box follows the walls of one place, in plan units, so that reflections
// stay on them as the player moves. The roof of the pithead just mirrors the
// sky. The capture point stands at eye height in its middle unless something is
// in the way. A last number gives the ground there.
const boxes: readonly (readonly [x0: number, z0: number, x1: number, z1: number, floor: number, top: number, x?: number, z?: number,
  eye?: number])[] = [
  // The yards.
  [48, 369.5, 124, 446.5, yard, 9], [124, 401, 200, 457.5, yard, 9, 160, 418], [200, 402, 271, 450, yard, 9, 240, 424],
  [271, 402, 315.5, 454, yard, 9, 294, 424], [325, 338, 339.5, 392.5, yard, 9], [292, 437, 353, 500, yard, 9, 340, 480],
  [353, 459.5, 421, 544, yard, 9, 406, 508], [400, 502, 505, 577, yard, 9, 468, 528], [462, 396.5, 547, 481, yard, 9, 512, 440],
  [521, 338, 547, 396.5, yard, 9, 528, 376], [547, 338, 640, 400, terrace, 9, 590, 354], [640, 338, 745.5, 422.5, terrace, 9, 712, 384],
  [547, 400, 585, 481, yard, 9, 566, 464],
  // Pithead, hall and wing.
  [317, 394, 339.5, 434, yard, 5.6, 336, 400], [341, 382, 397, 433.5, yard, 5.6, 376, 409], [341, 435, 397, 457.5, yard, 5.6, 370, 440],
  [341, 339.5, 366.5, 380.5, yard, 5.6, 356, 366], [368.5, 339.5, 397, 380.5, yard, 5.6, 384, 356],
  [399, 344, 473, 405, yard, 11, 416, 372], [399, 405, 473.5, 468, yard, 11, 446, 430], [400, 407, 419.5, 437, yard, 3.2, 412, 424],
  [422.5, 468, 460.5, 500.5, yard, 3.4], [484, 344, 518.5, 371, yard, 3.2, 500, 350], [484, 344, 518.5, 371, gallery, 6.3, 508, 350],
  [480.5, 373, 518.5, 394.5, yard, 6.3, 488, 384],
  // Passages, ramp house, shed, bay and shelter.
  [379, 294, 400, 331, yard, 3.2], [477, 294, 500.5, 331, yard, 3.2], [402, 245, 475, 293, landing, 6, 440, 284, yard],
  [402, 293, 475, 331, yard, 6, 446, 306],
  [421, 210.5, 455, 245, landing, 4, 444, 236], [532, 484, 596.5, 561, yard, 7, 562, 522], [511, 496, 529.5, 534.5, yard, 3.7],
  [503, 537.5, 529.5, 574, yard, 2.9, 516, 548],
  // The mine: haulage way, chamber and pump room.
  [424, 245, 452, 298, -3.6, crust, 438, 272], [412, 298, 466, 341, ring, crust, 440, 328], [404, 338, 473, 396, pit, crust, 432, 388],
  [404, 396, 473, 457, pit, crust, 436, 412], [473, 350, 480, 379, ring, -1.7], [486, 348, 523, 381, ring, -1.7],
  [504, 381, 520, 408, pit, -1.7, 512, 404], [464, 403, 527, 427, pit, -4.1, 492, 414],
  // Tunnels, tanks, airway, lamp room and ducts.
  [482.5, 427, 499, 478, tunnel, -2.6, 491, 462], [482.5, 478, 499, 525.5, tunnel, -2.6, 491, 508],
  [499, 500, 547.5, 525.5, tunnel, -2.6, 522, 517],
  [522, 525.5, 543, 550, tunnel, -2.4, 532, 534], [530.5, 550, 541, 574, -3.1, crust, 536, 569], [424, 474.5, 482.5, 491.5, tunnel, -2.7],
  [371, 474.5, 424, 491.5, ring, -1.9, 390, 484], [379, 446, 403, 473, ring, -1.9, 391, 460],
  [449, 454, 482.5, 460, tunnel, -3.3, 462, 457],
  [414, 460, 456, 466, duct, -3.3, 430, 463],
]

export const probes: readonly Probe[] = boxes.map(([x0, z0, x1, z1, floor, top, x = (x0 + x1) / 2, z = (z0 + z1) / 2, foot = floor]) => ({
  bounds: new Box3(new Vector3(mx(x0), floor, mz(z0)), new Vector3(mx(x1), top, mz(z1))),
  eye: new Vector3(mx(x), foot + (top - foot < 1.8 ? .8 : 1.62), mz(z)),
  influence: 1,
}))
