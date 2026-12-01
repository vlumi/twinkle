import { expect, it } from 'vitest'
import { formatDuration } from './duration.ts'

it.each([
  [0, '0 s'],
  [42, '42 s'],
  [42.26, '42.3 s'],
  [60, '1 min'],
  [189, '3 min 9 s'],
  [3600, '1 h'],
  [12_274, '3 h 24 min'],
  [86_400, '24 h'],
])('formats %d seconds as %s', (seconds, text) => {
  expect(formatDuration(seconds)).toBe(text)
})
