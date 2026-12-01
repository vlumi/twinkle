import { expect, it } from 'vitest'
import { average, deviation, sum } from './moments.ts'

it('adds up, averages and measures the spread of a sample', () => {
  const values = [2, 4, 4, 4, 5, 5, 7, 9]
  expect(sum(values)).toBe(40)
  expect(average(values)).toBe(5)
  expect(deviation(values)).toBeCloseTo(Math.sqrt(32 / 7))
})

it('sees no spread in a single value', () => {
  expect(deviation([3])).toBe(0)
  expect(deviation([])).toBe(0)
})
