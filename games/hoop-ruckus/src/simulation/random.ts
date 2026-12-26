// A small seeded generator, so a match can be replayed from its seed and inputs.
export class Random {
  private state: number

  constructor(seed: number) {
    this.state = seed >>> 0
  }

  // Uniform in [0, 1).
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let n = this.state
    n = Math.imul(n ^ n >>> 15, n | 1)
    n ^= n + Math.imul(n ^ n >>> 7, n | 61)
    return ((n ^ n >>> 14) >>> 0) / 4294967296
  }

  between(low: number, high: number) {
    return low + (high - low) * this.next()
  }

  // Standard normal, by the Box–Muller transform.
  normal() {
    return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next())
  }
}
