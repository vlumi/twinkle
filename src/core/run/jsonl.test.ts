import { describe, expect, it } from 'vitest'
import { fromJsonl, toJsonl } from './jsonl.ts'
import type { Run } from './run.ts'

const run: Run = {
  line: 'Test line',
  model: 'abc123',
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
      '{"schemaVersion":1,"line":"Test line","model":"abc123","source":"floor","seed":7,"durationSeconds":100}\n' +
        '{"at":0,"kind":"arrived","item":1,"variant":"v"}\n' +
        '{"at":2.5,"kind":"started","process":"a","item":1}\n',
    )
  })

  it('reads back what it wrote', () => {
    expect(fromJsonl(toJsonl(run))).toEqual(run)
  })

  it('keeps the conditions a run was made under', () => {
    const made = { ...run, conditions: { noise: true, drift: false } }
    expect(fromJsonl(toJsonl(made))).toEqual(made)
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

  it.each([
    [
      'an event without what its kind needs',
      '{"at":3,"kind":"started","item":1}',
      'line 4: a started event needs "process", a string',
    ],
    [
      'an item that is not a number',
      '{"at":3,"kind":"started","process":"a","item":"1"}',
      'line 4: a started event needs "item", a number',
    ],
    ['an event without a time', '{"kind":"down","process":"a"}', 'line 4 has no time from the start of the run'],
    [
      'a time before the start',
      '{"at":-1,"kind":"down","process":"a"}',
      'line 4 has no time from the start of the run',
    ],
    ['an event earlier than the one before it', '{"at":1,"kind":"down","process":"a"}', 'line 4 goes back in time'],
    [
      'an event after the end of the run',
      '{"at":101,"kind":"down","process":"a"}',
      'line 4 is after the end of the run',
    ],
  ])('rejects %s', (_case, line, message) => {
    expect(() => fromJsonl(toJsonl(run) + line + '\n')).toThrow(message)
  })

  it.each([
    ['a seed that is not a whole number', { seed: 1.5 }],
    ['a seed beyond the range of seeds', { seed: 2 ** 32 }],
    ['a duration that never ends', { durationSeconds: Number.MAX_VALUE * 10 }],
    ['an unknown source', { source: 'rumor' }],
    ['no model', { model: undefined }],
    ['another version of the format', { schemaVersion: 2 }],
    ['conditions that are not switches', { conditions: { noise: 'a little' } }],
  ])('rejects an origin with %s', (_case, change) => {
    const origin = JSON.stringify({
      schemaVersion: 1,
      line: 'Test line',
      model: 'abc123',
      source: 'floor',
      seed: 7,
      durationSeconds: 100,
      ...change,
    })
    expect(() => fromJsonl(origin.replace('null', '1e999') + '\n')).toThrow('line 1')
  })

  it('names the line that is not JSON', () => {
    const text = toJsonl(run) + 'oops\n'
    expect(() => fromJsonl(text)).toThrow('line 4 is not JSON')
  })

  it('reads which machine of a process an event is from', () => {
    const text = toJsonl(run) + '{"at":3,"kind":"down","process":"a","machine":2}\n'
    expect(fromJsonl(text).events.at(-1)).toEqual({ at: 3, kind: 'down', process: 'a', machine: 2 })
  })

  it.each([
    ['a machine that is not a number from 1', '{"at":3,"kind":"down","process":"a","machine":0}'],
    ['a machine on an event that is not at a process', '{"at":3,"kind":"arrived","item":9,"variant":"v","machine":1}'],
  ])('rejects %s', (_case, line) => {
    expect(() => fromJsonl(toJsonl(run) + line + '\n')).toThrow('line 4: "machine"')
  })
})
