import { describe, expect, it } from 'vitest'
import type { Variant } from './line.ts'
import { batchSequence, changeoverRate } from './schedule.ts'

function firstBatches(variants: Variant[], count: number): string {
  const sequence = batchSequence(variants)
  return Array.from({ length: count }, () => sequence.next().value.id).join(' ')
}

describe('batchSequence', () => {
  it('repeats a single variant', () => {
    expect(firstBatches([{ id: 'a', share: 1 }], 3)).toBe('a a a')
  })

  it('alternates two equal variants', () => {
    const variants = [
      { id: 'a', share: 0.5 },
      { id: 'b', share: 0.5 },
    ]
    expect(firstBatches(variants, 6)).toBe('a b a b a b')
  })

  it('spreads unequal variants instead of blocking them', () => {
    const variants = [
      { id: 'a', share: 0.6 },
      { id: 'b', share: 0.4 },
    ]
    expect(firstBatches(variants, 10)).toBe('a b a b a a b a b a')
  })

  it('honors the shares over a long run', () => {
    const variants = [
      { id: 'a', share: 0.7 },
      { id: 'b', share: 0.2 },
      { id: 'c', share: 0.1 },
    ]
    const batches = firstBatches(variants, 1000).split(' ')
    expect(batches.filter((id) => id === 'a')).toHaveLength(700)
    expect(batches.filter((id) => id === 'b')).toHaveLength(200)
    expect(batches.filter((id) => id === 'c')).toHaveLength(100)
  })
})

describe('changeoverRate', () => {
  it('is zero for a single variant', () => {
    expect(changeoverRate([{ id: 'a', share: 1 }])).toBe(0)
  })

  it('is one when two equal variants alternate', () => {
    const variants = [
      { id: 'a', share: 0.5 },
      { id: 'b', share: 0.5 },
    ]
    expect(changeoverRate(variants)).toBe(1)
  })

  it('drops when one variant sometimes follows itself', () => {
    const variants = [
      { id: 'a', share: 0.6 },
      { id: 'b', share: 0.4 },
    ]
    expect(changeoverRate(variants)).toBeCloseTo(0.8, 2)
  })
})
