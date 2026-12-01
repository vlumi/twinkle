import { expect, it } from 'vitest'
import { formatDuration, formatDurationShort } from './duration.ts'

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

it.each([
  [0, '0 s'],
  [45.12, '45.1 s'],
  [99.9, '99.9 s'],
  [99.96, '1.7 min'],
  [450, '7.5 min'],
  [3600, '60 min'],
  [5970, '1.7 h'],
  [12_274, '3.4 h'],
])('formats %d seconds in one unit as %s', (seconds, text) => {
  expect(formatDurationShort(seconds)).toBe(text)
})
