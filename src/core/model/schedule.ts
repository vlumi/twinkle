import type { Variant } from './line.ts'

/**
 * The variant of each successive batch: a smooth weighted round-robin over the shares, which spreads
 * the variants as evenly as the shares allow instead of running each one out in a block.
 */
export function* batchSequence(variants: readonly Variant[]): Generator<Variant, never> {
  const credit = variants.map(() => 0)
  for (;;) {
    let next = 0
    variants.forEach((variant, index) => {
      credit[index]! += variant.share
      if (credit[index]! > credit[next]!) next = index
    })
    credit[next]! -= 1
    yield variants[next]!
  }
}

const SEQUENCE_SAMPLE = 1000

/** The share of batches that start with a changeover, measured over a long stretch of the sequence. */
export function changeoverRate(variants: readonly Variant[]): number {
  if (variants.length < 2) return 0
  const sequence = batchSequence(variants)
  let previous = sequence.next().value
  let changes = 0
  for (let batch = 0; batch < SEQUENCE_SAMPLE; batch++) {
    const current = sequence.next().value
    if (current.id !== previous.id) changes++
    previous = current
  }
  return changes / SEQUENCE_SAMPLE
}
