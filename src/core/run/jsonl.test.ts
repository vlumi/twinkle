import { describe, expect, it } from 'vitest'
import { fromJsonl, toJsonl } from './jsonl.ts'
import type { Run } from './run.ts'

const run: Run = {
  line: 'Test line',
  source: 'floor',
  seed: 7,
  durationSeconds: 100,
  events: [
    { at: 0, kind: 'arrived', item: 1, variant: 'v' },
    { at: 2.5, kind: 'started', process: 'a', item: 1 },
  ],
}

describe('a run as JSONL', () => {
  it('puts the origin on the first line and an event on each line after it', () => {
    expect(toJsonl(run)).toBe(
      '{"line":"Test line","source":"floor","seed":7,"durationSeconds":100}\n' +
        '{"at":0,"kind":"arrived","item":1,"variant":"v"}\n' +
        '{"at":2.5,"kind":"started","process":"a","item":1}\n',
    )
  })

  it('reads back what it wrote', () => {
    expect(fromJsonl(toJsonl(run))).toEqual(run)
  })

  it('rejects an empty file', () => {
    expect(() => fromJsonl('\n')).toThrow('empty')
  })

  it('rejects a first line that is not an origin', () => {
    expect(() => fromJsonl('{"at":0,"kind":"down","process":"a"}\n')).toThrow('line 1')
  })

  it('names the line that is not an event', () => {
    const text = toJsonl(run) + '{"at":3,"kind":"exploded"}\n'
    expect(() => fromJsonl(text)).toThrow('line 4')
  })

  it('names the line that is not JSON', () => {
    const text = toJsonl(run) + 'oops\n'
    expect(() => fromJsonl(text)).toThrow('line 4 is not JSON')
  })
})
