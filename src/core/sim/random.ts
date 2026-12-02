import type { Distribution } from '../model/distribution.ts'

/**
 * Seeded random numbers (mulberry32). Named streams are derived from the seed alone, so each part of a
 * simulation draws from its own sequence: changing one process leaves the numbers of the others as they
 * were, and two runs of a what-if differ only where the model does.
 */
export class Random {
  private readonly seed: number
  private state: number

  constructor(seed: number) {
    this.seed = seed >>> 0
    this.state = this.seed
  }

  /** Uniform in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000
  }

  stream(name: string): Random {
    return new Random(derivedSeed(this.seed, name))
  }

  sample(distribution: Distribution): number {
    switch (distribution.kind) {
      case 'constant':
        return distribution.value
      case 'exponential':
        return -distribution.mean * Math.log(1 - this.next())
      case 'normal':
        return this.positiveNormal(distribution.mean, distribution.sd)
      case 'lognormal': {
        const sigmaSquared = Math.log(1 + (distribution.sd / distribution.mean) ** 2)
        const mu = Math.log(distribution.mean) - sigmaSquared / 2
        return Math.exp(mu + Math.sqrt(sigmaSquared) * this.standardNormal())
      }
    }
  }

  private positiveNormal(mean: number, sd: number): number {
    for (;;) {
      const value = mean + sd * this.standardNormal()
      if (value > 0) return value
    }
  }

  private standardNormal(): number {
    const radius = Math.sqrt(-2 * Math.log(1 - this.next()))
    return radius * Math.cos(2 * Math.PI * this.next())
  }
}

/** The seed of a named stream: a seed of its own for something that must share no draw with the seed it came from. */
export function derivedSeed(seed: number, name: string): number {
  return mix((seed >>> 0) ^ hash(name))
}

/** FNV-1a. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  return h >>> 0
}

/** The finalizer of MurmurHash3, so that neighboring seeds do not give neighboring streams. */
function mix(value: number): number {
  let h = value >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}
