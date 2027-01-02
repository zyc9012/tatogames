// Repeatable choices for one place on the map.
export function choices(x: number, z: number) {
  let n = (Math.imul(Math.round(x * 64) + 7919, 374761393) ^ Math.imul(Math.round(z * 64) + 104729, 668265263)) >>> 0
  const next = () => {
    n = (Math.imul(n ^ n >>> 15, 2246822519) + 1013904223) >>> 0
    return ((n ^ n >>> 13) >>> 0) / 2 ** 32
  }
  next()
  return {
    next,
    between: (lo: number, hi: number) => lo + (hi - lo) * next(),
    chance: (share: number) => next() < share,
    pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]!,
  }
}
