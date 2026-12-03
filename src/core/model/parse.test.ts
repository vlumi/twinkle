import { describe, expect, it } from 'vitest'
import sample from '../../../lines/sample.json' with { type: 'json' }
import { parseLineModel, type Issue } from './parse.ts'

function issuesOf(input: unknown): Issue[] {
  const result = parseLineModel(input)
  return result.ok ? [] : result.issues
}

function sampleWith(change: (line: typeof sample) => void): unknown {
  const line = JSON.parse(JSON.stringify(sample)) as typeof sample
  change(line)
  return line
}

describe('parseLineModel', () => {
  it('accepts the sample line unchanged', () => {
    const result = parseLineModel(sample)
    expect(result).toEqual({ ok: true, model: sample })
  })

  it('rejects something that is not an object, once', () => {
    expect(issuesOf('a line')).toEqual([{ path: '(root)', message: 'expected an object' }])
  })

  it('reports a missing section without listing its fields', () => {
    const line = sampleWith((line) => Reflect.deleteProperty(line, 'customer'))
    expect(issuesOf(line)).toEqual([{ path: 'customer', message: 'expected an object' }])
  })

  it('reports every problem with the path to it', () => {
    const line = sampleWith((line) => {
      line.shiftSeconds = 0
      line.processes[2]!.cycleTime.mean = -1
      line.processes[4]!.operators = 1.5
    })
    expect(issuesOf(line)).toEqual([
      { path: 'shiftSeconds', message: 'expected a positive number' },
      { path: 'processes[2].cycleTime.mean', message: 'expected a positive number' },
      { path: 'processes[4].operators', message: 'expected a non-negative integer' },
    ])
  })

  it('rejects a field it does not know, wherever it is', () => {
    const line = sampleWith((line) => {
      Object.assign(line, { notes: 'second shift only' })
      Object.assign(line.processes[2]!.cycleTime, { unit: 'minutes' })
      Object.assign(line.finishedGoods, { capactiy: 10 })
    })
    expect(issuesOf(line)).toEqual([
      { path: 'processes[2].cycleTime.unit', message: 'unknown field' },
      { path: 'finishedGoods.capactiy', message: 'unknown field' },
      { path: 'notes', message: 'unknown field' },
    ])
  })

  it('reads a line that does not say its version as the current one', () => {
    const line = sampleWith((line) => Reflect.deleteProperty(line, 'schemaVersion'))
    expect(parseLineModel(line)).toEqual({ ok: true, model: sample })
  })

  it('rejects a line written for another version of the format', () => {
    const line = sampleWith((line) => (line.schemaVersion = 2))
    expect(issuesOf(line)).toEqual([
      { path: 'schemaVersion', message: 'this is version 2 of the format, and only version 1 is read' },
    ])
  })

  it('rejects an unknown distribution', () => {
    const line = sampleWith((line) => (line.processes[0]!.cycleTime.kind = 'weibull'))
    expect(issuesOf(line)).toEqual([
      { path: 'processes[0].cycleTime.kind', message: 'expected one of constant, exponential, normal, lognormal' },
    ])
  })

  it('rejects a line without processes', () => {
    const line = sampleWith((line) => (line.processes = []))
    expect(issuesOf(line)).toEqual([{ path: 'processes', message: 'expected a non-empty array' }])
  })

  it('rejects duplicate process ids', () => {
    const line = sampleWith((line) => (line.processes[1]!.id = 'stamping'))
    expect(issuesOf(line)).toEqual([{ path: 'processes[1].id', message: 'duplicate id "stamping"' }])
  })

  it.each(['customer', 'line'])('rejects a process that takes the reserved id "%s"', (id) => {
    const line = sampleWith((line) => (line.processes[4]!.id = id))
    expect(issuesOf(line)).toEqual([
      { path: 'processes[4].id', message: `"${id}" is reserved, a process needs another id` },
    ])
  })

  it('rejects stock above the capacity of its buffer', () => {
    const line = sampleWith((line) => (line.finishedGoods.initialStock = 201))
    expect(issuesOf(line)).toEqual([{ path: 'finishedGoods.initialStock', message: 'exceeds the capacity of 200' }])
  })

  it('rejects variant shares that do not add up to one', () => {
    const line = sampleWith((line) => (line.variants[0]!.share = 0.5))
    expect(issuesOf(line)).toEqual([{ path: 'variants', message: 'shares add up to 0.9, expected 1' }])
  })

  it('rejects a pacemaker that is not a process of the line', () => {
    const line = sampleWith((line) => (line.schedule.pacemaker = 'plating'))
    expect(issuesOf(line)).toEqual([{ path: 'schedule.pacemaker', message: 'no process has the id "plating"' }])
  })

  it('reads how many machines a process has, and takes it to have one when it does not say', () => {
    const result = parseLineModel(sampleWith((line) => Object.assign(line.processes[2]!, { machines: 2 })))
    expect(result.ok && result.model.processes.map((process) => process.machines)).toEqual([
      undefined,
      undefined,
      2,
      undefined,
      undefined,
    ])
  })

  it('rejects a process with no machine, or with part of one', () => {
    for (const machines of [0, 1.5]) {
      expect(issuesOf(sampleWith((line) => Object.assign(line.processes[2]!, { machines })))).toEqual([
        { path: 'processes[2].machines', message: 'expected a positive integer' },
      ])
    }
  })
})
