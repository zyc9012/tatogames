import { coralBay } from './coral-bay/layout.ts'
import { townHighway } from './town-highway/layout.ts'

export { coralBay, townHighway }
export const courses = [coralBay, townHighway] as const
export type Course = typeof courses[number]
