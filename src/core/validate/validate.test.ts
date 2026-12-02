import { describe, expect, it } from 'vitest'
import { ALL_EFFECTS, hiddenLine, type FloorEffects } from '../floor/hidden.ts'
import { recordShift } from '../floor/record.ts'
import { sampleLine } from '../model/sample.ts'
import type { Run } from '../run/run.ts'
import { excess } from './compare.ts'
import { validate } from './validate.ts'

const line = sampleLine()

function shifts(seeds: number[], effects: FloorEffects): Run[] {
  return seeds.map((seed) => recordShift(line, { seed, effects }))
}

describe('validate, with everything on the floor being something the model can express', () => {
  const effects = { ...ALL_EFFECTS, sharedOperator: false }
  const validation = validate(line, shifts([1, 2, 3, 4, 5], effects), recordShift(line, { seed: 100, effects }))

  it('holds', () => {
    expect(validation.holds).toBe(true)
    expect(validation.errorScore).toBeLessThan(0.05)
  })

  it('finds no process where the model fails', () => {
    expect(validation.errorLivesAt).toBeNull()
  })

  it('says what it was fitted to, tried against and predicted with', () => {
    expect(validation.calibratedOn.map((origin) => origin.seed)).toEqual([1, 2, 3, 4, 5])
    expect(validation.against).toEqual({ line: 'Bracket line', source: 'floor', seed: 100, durationSeconds: 27_000 })
    expect(validation.prediction).toEqual({ seed: 1, replications: 50, durationSeconds: 27_000 })
  })

  it('starts the prediction from the stock counted in the run it is tried against', () => {
    const hidden = hiddenLine(line, effects).line
    expect(validation.model.processes.map((process) => process.inbound.initialStock)).toEqual(
      hidden.processes.map((process) => process.inbound.initialStock),
    )
    expect(validation.model.finishedGoods.initialStock).toBe(hidden.finishedGoods.initialStock)
  })
})

describe('validate, with an operator shared behind the back of the model', () => {
  const validation = validate(
    line,
    shifts([1, 2, 3, 4, 5], ALL_EFFECTS),
    recordShift(line, { seed: 100, effects: ALL_EFFECTS }),
  )

  it('names a process that shares the operator as the place where the error lives', () => {
    expect(validation.errorLivesAt).toBe('stamping')
  })

  it('shows the error there as far outside what chance allows', () => {
    const stamping = validation.processes.find((process) => process.id === 'stamping')!
    const wait = stamping.comparisons.find((each) => each.measure === 'wait')!
    expect(wait.holds).toBe(false)
    expect(wait.measured).toBeGreaterThan(wait.predicted * 2)
    expect(excess(wait)).toBeGreaterThan(5)
  })

  it('does not hold', () => {
    expect(validation.holds).toBe(false)
  })
})

describe('validate', () => {
  it('refuses to try the model against a run it is calibrated on', () => {
    const [a, b] = shifts([1, 2], ALL_EFFECTS)
    const sameAsA = recordShift(line, { seed: 1, effects: ALL_EFFECTS })
    expect(() => validate(line, [a!, b!], sameAsA)).toThrow('one of the runs it is calibrated on')
  })

  it('starts the prediction from the stock counted in the unseen run, not from the stock it was calibrated with', () => {
    const [a] = shifts([1], ALL_EFFECTS)
    const unseen = recordShift(line, { seed: 2, effects: ALL_EFFECTS })
    const fewer = {
      ...unseen,
      events: unseen.events.filter((event) => event.kind !== 'counted' || event.item % 2 === 0),
    }

    const counted = (place: string) =>
      fewer.events.filter((event) => event.kind === 'counted' && event.before === place).length
    const validation = validate(line, [a!], fewer, { replications: 2 })

    expect(validation.model.processes.map((process) => process.inbound.initialStock)).toEqual(
      line.processes.map((process) => counted(process.id)),
    )
    expect(validation.model.finishedGoods.initialStock).toBe(counted('customer'))
  })

  it('gives the same validation for the same runs and seed', () => {
    const [a, b] = shifts([1, 2], ALL_EFFECTS)
    const options = { replications: 5, seed: 9 }
    expect(validate(line, [a!], b!, options)).toEqual(validate(line, [a!], b!, options))
  })

  it('predicts with as many replications as asked for, from the seed given', () => {
    const [a, b] = shifts([1, 2], ALL_EFFECTS)
    expect(validate(line, [a!], b!, { replications: 5, seed: 9 }).prediction).toMatchObject({
      seed: 9,
      replications: 5,
    })
  })
})
