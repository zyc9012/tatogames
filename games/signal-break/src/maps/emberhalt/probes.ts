import { Box3, Vector3 } from 'three'
import type { Probe } from '../../render/reflections.ts'
import { m } from './plan.ts'

// Each box follows the walls of one place, in plan units, so that reflections
// stay on them as the player moves. The capture point stands at eye height in
// its middle unless something is in the way or the ground slopes.
type Place = readonly [x0: number, z0: number, x1: number, z1: number, floor: number, top: number, x?: number, z?: number, ground?: number]
const boxes: readonly Place[] = [
  // Platform A with the ramp, and the side platform behind the bridge.
  [463, 76, 594, 138, 3.6, 11.2, 560, 110], [592, 25, 697, 104, 3.6, 11, 655, 62], [594, 104, 636, 156, 3.6, 10, 615, 148],
  [636, 104, 700, 190, 1.8, 9, 668, 150], [469, 117, 510, 252, 3.6, 9.8, 486, 186], [397, 252, 510, 326, 1.8, 9.8, 450, 306],
  // The goods yard, the underpass and mid.
  [245, 111, 319, 204, 0, 8.8, 282, 158], [319, 111, 368, 215, 0, 9, 345, 176], [368, 113, 462, 215, 0, 9.4, 440, 186],
  [462, 139, 510, 196, 0, 3.1, 486, 166], [510, 139, 636, 210, 0, 9, 580, 176], [319, 215, 380, 288, 0, 9.4, 345, 250],
  [330, 288, 380, 360, 0, 9.6, 352, 336], [328, 360, 380, 426, 1.2, 9.6, 352, 394], [378, 320, 404, 420, 1.8, 9.8, 391, 372],
  [294, 420, 404, 520, 1.8, 10, 350, 470], [400, 466, 502, 506, 1.8, 10, 452, 486], [333, 503, 361, 659, 1.8, 10, 346, 600],
  // The shed, its yard and the lake side.
  [441, 503, 555, 620, 1.8, 10, 486, 556], [508, 419, 554, 462, 0, 5.85, 528, 438], [508, 462, 554, 506, 1, 5.85, 531, 486],
  [504, 342, 600, 419, 0, 10, 560, 394], [600, 342, 727, 419, 0, 10, 660, 392], [628, 210, 730, 342, 0, 10.4, 664, 280],
  [580, 419, 635, 519, 0, 9.6, 606, 470], [635, 419, 727, 525, -1.35, 6.2, 664, 500],
  // The signal yard, both halls and the subway.
  [45, 136, 195, 263, 1.65, 9, 124, 190], [57, 58, 195, 136, 1.65, 10, 124, 104], [57, 11, 103, 58, 1.65, 9, 80, 46],
  [199, 86, 245, 204, 1.65, 9, 222, 142], [71, 247, 97, 310, 1.65, 5.35, 84, 280], [48, 310, 140, 378, 1.65, 6.1, 92, 350],
  [140, 331, 249, 378, 1.65, 6.1, 180, 356], [126, 378, 152, 430, 1.65, 5.35, 139, 404], [212, 287, 333, 329, 0, 3.55, 262, 307],
  // The coal yard and the attackers' side: the ramp, the goods platform, the
  // road from its top to the bottom, and the way to mid behind the walls.
  [69, 430, 211, 520, 1.65, 9.4, 128, 480], [69, 520, 211, 567, 1.65, 8.6, 130, 545], [66, 567, 118, 640, 1.65, 11, 84, 601, 2.95],
  [118, 567, 260, 659, 4.2, 11, 190, 625], [41, 659, 260, 737, 4.08, 11, 150, 690], [260, 659, 380, 753, 2.5, 11.4, 320, 690, 3.4],
  [380, 659, 501, 753, 1.8, 10, 445, 700], [333, 620, 488, 659, 1.8, 10, 420, 644],
]

export const probes: readonly Probe[] = boxes.map(([x0, z0, x1, z1, floor, top, x = (x0 + x1) / 2, z = (z0 + z1) / 2, ground = floor]) => ({
  bounds: new Box3(new Vector3(m(x0), floor, m(z0)), new Vector3(m(x1), top, m(z1))),
  eye: new Vector3(m(x), ground + 1.62, m(z)),
  influence: 1,
}))
