/** A duration in seconds. `normal` is truncated at zero when sampled, so keep its sd well below its mean. */
export type Distribution =
  | { kind: 'constant'; value: number }
  | { kind: 'exponential'; mean: number }
  | { kind: 'normal'; mean: number; sd: number }
  | { kind: 'lognormal'; mean: number; sd: number }

export type DistributionKind = Distribution['kind']

export function mean(distribution: Distribution): number {
  return distribution.kind === 'constant' ? distribution.value : distribution.mean
}

export function standardDeviation(distribution: Distribution): number {
  switch (distribution.kind) {
    case 'constant':
      return 0
    case 'exponential':
      return distribution.mean
    case 'normal':
    case 'lognormal':
      return distribution.sd
  }
}

export function coefficientOfVariation(distribution: Distribution): number {
  const m = mean(distribution)
  return m === 0 ? 0 : standardDeviation(distribution) / m
}
