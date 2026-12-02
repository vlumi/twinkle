import { describe, expect, it } from 'vitest'
import { ALL_EFFECTS } from '../floor/effects.ts'
import { recordShift } from '../floor/record.ts'
import { sampleLine } from '../model/sample.ts'
import type { Comparison, Measure } from '../validate/compare.ts'
import { validate, type Validation } from '../validate/validate.ts'
import { confidenceIn } from './confidence.ts'
import type { Scenario } from './scenario.ts'

const line = sampleLine()

function comparison(measure: Measure, holds: boolean): Comparison {
  return { measure, measured: 1, predicted: 1, spread: 0, tolerance: 0, holds, sharp: true }
}

/** A validation of the sample line in which everything holds, except the comparisons named as `place/measure`. */
function validationWith(...off: string[]): Validation {
  const at = (place: string, measures: Measure[]) =>
    measures.map((measure) => comparison(measure, !off.includes(`${place}/${measure}`)))
  return {
    overall: at('line', ['throughput', 'lead time', 'stock']),
    processes: line.processes.map((process) => ({
      id: process.id,
      comparisons: at(process.id, ['wait', 'stock', 'cycle time', 'occupied']),
    })),
    finishedGoods: at('customer', ['wait', 'stock']),
  } as Validation
}

const fasterPainting: Scenario = {
  name: 'Faster painting',
  changes: [{ target: 'painting', lever: 'cycle time', value: 40 }],
}
const muchFasterPainting: Scenario = {
  name: 'Much faster painting',
  changes: [{ target: 'painting', lever: 'cycle time', value: 30 }],
}
const smallerBatches: Scenario = {
  name: 'Smaller batches',
  changes: [{ target: 'line', lever: 'batch size', value: 25 }],
}

describe('confidenceIn', () => {
  it('has nothing to go on without a validation', () => {
    expect(confidenceIn(fasterPainting, line, undefined, 'throughput')).toEqual({
      level: 'unvalidated',
      doubts: [{ kind: 'not validated' }],
    })
  })

  it('supports a small step on a model that held', () => {
    expect(confidenceIn(fasterPainting, line, validationWith(), 'throughput')).toEqual({
      level: 'supported',
      doubts: [],
    })
  })

  it('calls a change of more than a quarter a stretch, and says by how much', () => {
    const confidence = confidenceIn(muchFasterPainting, line, validationWith(), 'throughput')
    expect(confidence.level).toBe('stretched')
    expect(confidence.doubts).toEqual([
      { kind: 'far from measured', target: 'painting', lever: 'cycle time', share: 30 / 42 - 1 },
    ])
  })

  it('does not support a ranking on a measure the model got wrong', () => {
    const confidence = confidenceIn(fasterPainting, line, validationWith('line/lead time'), 'leadTime')
    expect(confidence).toEqual({ level: 'unsupported', doubts: [{ kind: 'measure off', measure: 'lead time' }] })
  })

  it('does support a ranking on another measure than the one the model got wrong', () => {
    expect(confidenceIn(fasterPainting, line, validationWith('line/lead time'), 'throughput').level).toBe('supported')
  })

  it('does not support a change to a process the model got wrong', () => {
    const validation = validationWith('painting/wait', 'painting/stock')
    expect(confidenceIn(fasterPainting, line, validation, 'throughput')).toEqual({
      level: 'unsupported',
      doubts: [{ kind: 'place off', where: 'painting', measures: ['wait', 'stock'] }],
    })
  })

  it('is no longer sure when the model is wrong at a process the scenario leaves alone', () => {
    expect(confidenceIn(fasterPainting, line, validationWith('stamping/wait'), 'throughput')).toEqual({
      level: 'stretched',
      doubts: [{ kind: 'off elsewhere', places: ['stamping'] }],
    })
  })

  it('counts a change to the line as a change to every process', () => {
    const confidence = confidenceIn(
      smallerBatches,
      line,
      validationWith('stamping/wait', 'customer/stock'),
      'throughput',
    )
    expect(confidence.level).toBe('unsupported')
    expect(confidence.doubts).toEqual([
      { kind: 'place off', where: 'stamping', measures: ['wait'] },
      { kind: 'place off', where: 'customer', measures: ['stock'] },
    ])
  })

  it('counts a change to the finished goods buffer against what the model knows of finished goods', () => {
    const scenario: Scenario = {
      name: 'Less finished stock',
      changes: [{ target: 'customer', lever: 'buffer capacity', value: 180 }],
    }
    expect(confidenceIn(scenario, line, validationWith('customer/stock'), 'stock').level).toBe('unsupported')
    expect(confidenceIn(scenario, line, validationWith('painting/stock'), 'stock').level).toBe('stretched')
  })

  it('lists every doubt, and takes the worst of them for the level', () => {
    const confidence = confidenceIn(muchFasterPainting, line, validationWith('painting/wait'), 'throughput')
    expect(confidence.level).toBe('unsupported')
    expect(confidence.doubts.map((doubt) => doubt.kind)).toEqual(['place off', 'far from measured'])
  })
})

describe('confidenceIn, with validations of the floor', () => {
  const shifts = (effects: typeof ALL_EFFECTS) => [1, 2, 3, 4, 5].map((seed) => recordShift(line, { seed, effects }))
  const unseen = (effects: typeof ALL_EFFECTS) => recordShift(line, { seed: 100, effects })
  const fasterStamping: Scenario = {
    name: 'Faster stamping',
    changes: [{ target: 'stamping', lever: 'cycle time', value: 19 }],
  }

  it('supports a small change to stamping when the floor has nothing the model cannot express', () => {
    const effects = { ...ALL_EFFECTS, sharedOperator: false }
    const validation = validate(line, shifts(effects), unseen(effects))
    expect(confidenceIn(fasterStamping, validation.model, validation, 'throughput').level).toBe('supported')
  })

  it('supports no scenario at all when an operator is shared behind the back of the model', () => {
    const validation = validate(line, shifts(ALL_EFFECTS), unseen(ALL_EFFECTS))
    for (const process of line.processes) {
      const slower: Scenario = {
        name: `Slower ${process.id}`,
        changes: [
          {
            target: process.id,
            lever: 'cycle time',
            value: process.cycleTime.kind === 'constant' ? 1 : process.cycleTime.mean * 1.1,
          },
        ],
      }
      expect(confidenceIn(slower, validation.model, validation, 'throughput').level).not.toBe('supported')
    }
  })

  it('does not support it when stamping shares its operator behind the back of the model', () => {
    const validation = validate(line, shifts(ALL_EFFECTS), unseen(ALL_EFFECTS))
    const confidence = confidenceIn(fasterStamping, validation.model, validation, 'throughput')
    expect(confidence.level).toBe('unsupported')
    expect(confidence.doubts[0]).toMatchObject({ kind: 'place off', where: 'stamping' })
  })
})
