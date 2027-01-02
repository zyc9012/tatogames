import { Color, Vector3 } from 'three'
import { hour } from './lighting.ts'

// Light for everything outside the town that no bake reaches: the sun and a
// plain sky over warm ground.
export const toSun = { value: new Vector3().copy(hour.sunlight).normalize() }
const sun = new Color(hour.sun.color).multiplyScalar(hour.sun.strength / Math.PI).toArray().map(v => v.toFixed(3)).join(', ')
export const openLight = `
  vec3 openLight(vec3 albedo, vec3 normal, vec3 toSun) {
    vec3 around = mix(vec3(.30, .25, .18), vec3(.48, .58, .72), .5 + .5 * normal.y);
    return albedo * (vec3(${sun}) * max(0.0, dot(normal, toSun)) + around);
  }`

// Seconds, and how far the front of the train has come along the viaduct.
export interface Clock {
  time: { value: number }
  train: { value: number }
}
