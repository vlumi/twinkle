import { expect, it } from 'vitest'
import { Queue } from './queue.ts'

it('hands items back in the order they came, through many refills', () => {
  const queue = new Queue<number>()
  const seen: number[] = []
  let next = 0
  for (let round = 0; round < 5000; round++) {
    queue.push(next++)
    queue.push(next++)
    seen.push(queue.shift()!)
  }
  expect(queue.length).toBe(5000)
  expect(queue.peek()).toBe(5000)
  expect(seen).toEqual(Array.from({ length: 5000 }, (_, index) => index))
})

it('is empty-handed when empty', () => {
  const queue = new Queue<number>()
  expect(queue.shift()).toBeUndefined()
  expect(queue.peek()).toBeUndefined()
  expect(queue.length).toBe(0)
})
