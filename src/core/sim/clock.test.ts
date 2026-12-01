import { describe, expect, it } from 'vitest'
import { Clock } from './clock.ts'
import { Random } from './random.ts'

describe('Clock', () => {
  it('runs actions in time order, whatever order they were scheduled in', () => {
    const clock = new Clock()
    const random = new Random(3)
    const seen: number[] = []
    const delays = Array.from({ length: 500 }, () => random.next() * 100)
    for (const delay of delays) clock.after(delay, () => seen.push(clock.now))

    clock.runUntil(100)

    expect(seen).toEqual(delays.toSorted((a, b) => a - b))
  })

  it('keeps the scheduling order for actions at the same instant', () => {
    const clock = new Clock()
    const seen: string[] = []
    clock.after(5, () => seen.push('first'))
    clock.after(5, () => seen.push('second'))
    clock.after(5, () => seen.push('third'))

    clock.runUntil(10)

    expect(seen).toEqual(['first', 'second', 'third'])
  })

  it('lets an action schedule further actions', () => {
    const clock = new Clock()
    const seen: number[] = []
    const tick = () => {
      seen.push(clock.now)
      clock.after(10, tick)
    }
    clock.after(0, tick)

    clock.runUntil(35)

    expect(seen).toEqual([0, 10, 20, 30])
  })

  it('stops at the end and leaves later actions pending', () => {
    const clock = new Clock()
    const seen: number[] = []
    clock.after(10, () => seen.push(clock.now))
    clock.after(20, () => seen.push(clock.now))

    clock.runUntil(20)
    expect(seen).toEqual([10])
    expect(clock.now).toBe(20)

    clock.runUntil(21)
    expect(seen).toEqual([10, 20])
  })

  it('does not run a cancelled action', () => {
    const clock = new Clock()
    const seen: string[] = []
    const timer = clock.after(5, () => seen.push('cancelled'))
    clock.after(6, () => seen.push('kept'))
    timer.cancel()

    clock.runUntil(10)

    expect(seen).toEqual(['kept'])
  })

  it('refuses to schedule into the past', () => {
    expect(() => new Clock().after(-1, () => {})).toThrow()
    expect(() => new Clock().after(Number.NaN, () => {})).toThrow()
  })
})
