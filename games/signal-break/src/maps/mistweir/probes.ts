import { Box3, Vector3 } from 'three'
import type { Probe } from '../../render/reflections.ts'
import { bank, channel, dock, dormitory, drain, hall, mx, mz, passage, yard } from './plan.ts'

// Each box follows the walls of one place, in plan units, so that reflections
// stay on them as the player moves. The capture point stands at eye height in
// its middle unless something is in the way.
const boxes: readonly (readonly [x0: number, z0: number, x1: number, z1: number, floor: number, top: number, x?: number, z?: number])[] = [
  // Repair yard, terrace, aqueduct and the way to it.
  [14, 94, 102, 190, yard, 7, 76, 160], [102, 76, 184, 200, yard, 7, 140, 146], [184, 76, 252, 200, yard, 7, 216, 140],
  [63, 200, 252, 264, yard, 7, 160, 232], [66, 32, 133, 93, bank, 7, 122, 66], [264, 94, 345, 192, yard, 7, 300, 150],
  [345, 144, 417, 217, yard, 7.4, 396, 180], [367, 217, 434, 276, yard, 8, 396, 246],
  // Dormitory, kitchen and the rooms towards the lane.
  [133, 28, 175, 74, dormitory, 7, 150, 56], [175, 26, 263, 74, dormitory, 7, 216, 54], [263, 37, 318, 74, bank, 6.3, 300, 58],
  [318, 37, 360, 137, bank, 6.2, 336, 84], [363, 77, 462, 104, bank, 7.6, 420, 91], [363, 106, 494, 139, drain, 7, 380, 122],
  [462, 80, 539, 139, bank, 8, 514, 100], [466, 21, 539, 80, dock, 6.2, 508, 46], [538, 24, 596, 55, dock, 5.2, 570, 44],
  [596, 21, 705, 55, dock, 5.2, 650, 42],
  // The attackers' side.
  [596, 64, 672, 141, channel, 7, 640, 108], [661, 64, 805, 121, channel, 7, 740, 106], [781, 99, 851, 178, channel, 7.4, 818, 114],
  [596, 141, 661, 240, channel, 8, 630, 176], [787, 178, 871, 297, dock, 7.4, 826, 240], [790, 297, 828, 437, channel, 8, 808, 372],
  [828, 297, 860, 518, dock, 7.4, 842, 400], [709, 418, 828, 457, channel, 8, 756, 436], [678, 437, 738, 568, channel, 8, 704, 512],
  [752, 492, 856, 518, dock, 7, 800, 506], [621, 520, 678, 568, channel, 8, 664, 545],
  // Forecourt, spillway and the galleries around it.
  [562, 226, 676, 318, yard, 9, 616, 286], [485, 318, 676, 404, yard, 9, 610, 380], [434, 276, 562, 316, yard, 8, 500, 296],
  [341, 318, 509, 376, channel, 8, 430, 350], [345, 164, 367, 291, drain, 1.2, 356, 216], [315, 217, 367, 299, yard, 5.8, 350, 230],
  [305, 299, 341, 381, yard, 5.8, 322, 340], [291, 381, 338, 462, yard, 4.8, 312, 424], [209, 356, 288, 471, channel, 6.4, 234, 420],
  [396, 376, 461, 475, channel, 4.7, 429, 440], [299, 462, 456, 528, yard, 5.8, 390, 500],
  // Canteen.
  [73, 264, 130, 356, yard, 4.8, 96, 322], [130, 268, 247, 356, yard, 4.8, 180, 332],
  // Switchyard, spares and the defenders' side.
  [394, 528, 487, 705, yard, 9, 438, 600], [456, 499, 556, 584, dock, 8.4, 508, 548], [500, 584, 600, 706, dock, 7.6, 540, 612],
  [531, 499, 666, 568, dock, 8.4, 590, 532], [326, 660, 480, 755, dock, 7, 400, 706], [209, 471, 282, 667, channel, 7.4, 236, 560],
  [142, 569, 209, 631, channel, 4.4, 180, 600], [241, 660, 347, 737, channel, 7, 290, 690],
  // Powerhouse.
  [621, 607, 791, 706, hall, 12, 690, 684], [752, 518, 792, 616, passage, 7.7, 768, 580], [567, 660, 621, 702, hall, 7.7, 594, 690],
  [556, 588, 600, 660, hall, 7.7, 576, 628],
]

export const probes: readonly Probe[] = boxes.map(([x0, z0, x1, z1, floor, top, x = (x0 + x1) / 2, z = (z0 + z1) / 2]) => ({
  bounds: new Box3(new Vector3(mx(x0), floor, mz(z0)), new Vector3(mx(x1), top, mz(z1))),
  eye: new Vector3(mx(x), floor + 1.62, mz(z)),
  influence: 1,
}))
