import { describe, expect, it } from 'vitest'
import { ALL_EFFECTS, type FloorEffects } from '../floor/effects.ts'
import { recordShift } from '../floor/record.ts'
import { fingerprint } from '../model/fingerprint.ts'
import { sampleLine } from '../model/sample.ts'
import type { Run } from '../run/run.ts'
import { excess } from './compare.ts'
import { validate, type Validation } from './validate.ts'

const line = sampleLine()

function shifts(seeds: number[], effects: FloorEffects): Run[] {
  return seeds.map((seed) => recordShift(line, { seed, effects }))
}

/** Five shifts to calibrate on, and ten further ones to try the model against one by one. */
function validations(effects: FloorEffects): Validation[] {
  const calibration = shifts([1, 2, 3, 4, 5], effects)
  return shifts([101, 102, 103, 104, 105, 106, 107, 108, 109, 110], effects).map((unseen) =>
    validate(line, calibration, unseen, { replications: 30 }),
  )
}

describe('validate, with everything on the floor being something the model can express', () => {
  const tried = validations({ ...ALL_EFFECTS, sharedOperator: false })

  it('holds against nearly every unseen shift', () => {
    expect(tried.filter((validation) => validation.holds).length).toBeGreaterThanOrEqual(8)
  })

  it('scores well inside what chance allows', () => {
    for (const validation of tried) expect(validation.errorScore).toBeLessThan(1)
  })

  it('finds no process where the model fails, when it holds', () => {
    for (const validation of tried.filter((each) => each.holds)) expect(validation.errorLivesAt).toBeNull()
  })

  it('says what it was fitted to, tried against and predicted with', () => {
    const [validation] = tried
    expect(validation!.calibratedOn.map((origin) => origin.seed)).toEqual([1, 2, 3, 4, 5])
    expect(validation!.against).toEqual({
      line: 'Bracket line',
      model: fingerprint(line),
      source: 'floor',
      seed: 101,
      durationSeconds: 27_000,
      conditions: { noise: true, drift: true, sharedOperator: false },
    })
    expect(validation!.prediction).toEqual({ seed: 1, replications: 30, durationSeconds: 27_000 })
  })
})

describe('validate, with an operator shared behind the back of the model', () => {
  const tried = validations(ALL_EFFECTS)

  it('never holds', () => {
    expect(tried.filter((validation) => validation.holds)).toEqual([])
  })

  it('scores beyond what chance allows, every time', () => {
    for (const validation of tried) expect(validation.errorScore).toBeGreaterThan(1)
  })

  it('names a process that shares the operator as the place where the error lives', () => {
    expect(tried.filter((validation) => validation.errorLivesAt === 'stamping').length).toBeGreaterThanOrEqual(9)
  })

  it('shows the error there as far outside its tolerance', () => {
    for (const validation of tried) {
      const stamping = validation.processes.find((process) => process.id === 'stamping')!
      const wait = stamping.comparisons.find((each) => each.measure === 'wait')!
      expect(wait.holds).toBe(false)
      expect(wait.measured).toBeGreaterThan(wait.predicted * 2)
      expect(excess(wait)).toBeGreaterThan(3)
    }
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
