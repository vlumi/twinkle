import { describe, expect, it } from 'vitest'
import { ALL_EFFECTS } from '../floor/effects.ts'
import { recordShift } from '../floor/record.ts'
import { sampleLine } from '../model/sample.ts'
import { sensitivities } from './sensitivity.ts'
import { summarizeValidation } from './summary.ts'
import { validate } from './validate.ts'

const line = sampleLine()

function summaryWith(sharedOperator: boolean): string[] {
  const effects = { ...ALL_EFFECTS, sharedOperator }
  const calibration = [1, 2, 3].map((seed) => recordShift(line, { seed, effects }))
  const validation = validate(line, calibration, recordShift(line, { seed: 100, effects }), { replications: 20 })
  const hinges = sensitivities(validation.model, { ...validation.prediction, replications: 5 })
  return summarizeValidation(validation, hinges, line).split('\n')
}

describe('the summary of a validation', () => {
  const lines = summaryWith(true)

  it('says what was fitted to what and tried against what', () => {
    expect(lines[0]).toBe(
      'Bracket line: calibrated on 3 floor runs (seed 1, 2, 3), tried against a floor run (seed 100)',
    )
    expect(lines[1]).toBe('Prediction: 20 simulated shifts of 7 h 30 min, seeds from 1')
  })

  it('gives the verdict and names where the error lives', () => {
    expect(lines[3]).toMatch(
      /^Does not hold\. Error score \d+\.\d\d, where 1 is the edge of what chance allows\. The error lives at Stamping\.$/,
    )
  })

  it('lists every comparison, and how far off the failing ones are', () => {
    expect(
      lines.filter((each) =>
        / (holds|holds, but chance alone moves it too much to tell|off, .* times the tolerance)$/.test(each),
      ),
    ).toHaveLength(3 + 5 * 3 + 1)
    expect(lines.find((each) => each.startsWith('Stamping'))).toMatch(/wait .* off, \d+\.\d times the tolerance$/)
  })

  it('lists what the line hinges on, with what each parameter is known from', () => {
    const start = lines.findIndex((each) => each.startsWith('Hinges on'))
    expect(lines[start + 1]).toMatch(/^Painting, .* observations$/)
  })

  it('ends with what to trust and what not', () => {
    expect(lines.find((each) => each.startsWith('Trust it for: '))).toMatch(/Line \(/)
    expect(lines.find((each) => each.startsWith('Fiction for: '))).toMatch(/Stamping \(wait/)
    expect(lines.at(-1)).toMatch(/^Either way only near the runs it was fitted to/)
  })
})

describe('the summary of a validation that holds', () => {
  it('says so, and calls nothing fiction', () => {
    const lines = summaryWith(false)
    expect(lines[3]).toMatch(/^Holds\. Error score/)
    expect(lines.at(-2)).toBe('Fiction for: nothing this run could show.')
  })
})
