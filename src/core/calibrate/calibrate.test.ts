import { describe, expect, it } from 'vitest'
import { ALL_EFFECTS, NO_EFFECTS } from '../floor/effects.ts'
import { hiddenLine } from '../floor/hidden.ts'
import { recordShift } from '../floor/record.ts'
import { mean, standardDeviation } from '../model/distribution.ts'
import type { LineModel } from '../model/line.ts'
import { parseLineModel } from '../model/parse.ts'
import { sampleLine } from '../model/sample.ts'
import type { Run } from '../run/run.ts'
import { simulate } from '../sim/simulate.ts'
import { calibrate, type Parameter } from './calibrate.ts'

function shifts(count: number, effects = ALL_EFFECTS): Run[] {
  return Array.from({ length: count }, (_, index) => recordShift(sampleLine(), { seed: index + 1, effects }))
}

function expectClose(actual: number, expected: number, tolerance: number): void {
  expect(Math.abs(actual / expected - 1)).toBeLessThan(tolerance)
}

describe('calibrate, on runs from a line with known parameters', () => {
  const truth: LineModel = sampleLine()
  truth.processes[0]!.cycleTime = { kind: 'lognormal', mean: 23, sd: 3 }
  truth.processes[0]!.changeover = { kind: 'constant', value: 500 }
  truth.processes[2]!.cycleTime = { kind: 'lognormal', mean: 44, sd: 6 }
  truth.processes[2]!.failures = {
    timeBetween: { kind: 'exponential', mean: 3000 },
    timeToRepair: { kind: 'lognormal', mean: 360, sd: 200 },
  }
  truth.processes[4]!.inbound.initialStock = 4

  const run = simulate(truth, { seed: 3, durationSeconds: 27_000 * 60 })
  const { model, differences } = calibrate(sampleLine(), [run])
  const [stamping, , painting, , packing] = model.processes

  it('recovers the cycle times and their spread', () => {
    expectClose(mean(stamping!.cycleTime), 23, 0.01)
    expectClose(standardDeviation(stamping!.cycleTime), 3, 0.05)
    expectClose(mean(painting!.cycleTime), 44, 0.01)
    expectClose(standardDeviation(painting!.cycleTime), 6, 0.05)
  })

  it('recovers the changeover', () => {
    expectClose(mean(stamping!.changeover!), 500, 0.001)
  })

  it('recovers the failures', () => {
    expectClose(mean(painting!.failures!.timeBetween), 3000, 0.1)
    expectClose(mean(painting!.failures!.timeToRepair), 360, 0.1)
    expectClose(standardDeviation(painting!.failures!.timeToRepair), 200, 0.2)
  })

  it('takes the stock from the count', () => {
    expect(packing!.inbound.initialStock).toBe(4)
  })

  it('leaves alone what was already right', () => {
    expectClose(mean(model.processes[1]!.cycleTime), 46, 0.01)
    expect(model.finishedGoods).toEqual(sampleLine().finishedGoods)
    expect(model.schedule).toEqual(sampleLine().schedule)
  })

  it('keeps the family of every distribution', () => {
    model.processes.forEach((process, index) => {
      const nominal = sampleLine().processes[index]!
      expect(process.cycleTime.kind).toBe(nominal.cycleTime.kind)
      expect(process.changeover?.kind).toBe(nominal.changeover?.kind)
      expect(process.failures?.timeBetween.kind).toBe(nominal.failures?.timeBetween.kind)
    })
  })

  it('produces a valid line', () => {
    expect(parseLineModel(JSON.parse(JSON.stringify(model)))).toMatchObject({ ok: true })
  })

  it('reports each parameter next to its nominal value, with what it rests on', () => {
    const find = (where: string, parameter: Parameter) =>
      differences.find((each) => each.where === where && each.parameter === parameter)!

    expect(find('stamping', 'cycle time')).toMatchObject({ nominal: 20, calibrated: mean(stamping!.cycleTime) })
    expect(find('stamping', 'cycle time').samples).toBeGreaterThan(20_000)
    expect(find('packing', 'stock')).toEqual({
      where: 'packing',
      parameter: 'stock',
      nominal: 10,
      calibrated: 4,
      samples: 1,
    })
    expect(find('customer', 'stock')).toMatchObject({ nominal: 60, calibrated: 60 })
    expect(differences.filter((each) => each.where === 'packing').map((each) => each.parameter)).toEqual([
      'stock',
      'cycle time',
      'cycle time spread',
    ])
  })
})

describe('calibrate, on shifts from the floor', () => {
  it('finds the hidden parameters behind the noise', () => {
    const effects = { ...NO_EFFECTS, noise: true }
    const hidden = hiddenLine(sampleLine(), effects).line
    const { model } = calibrate(sampleLine(), shifts(20, effects))

    model.processes.forEach((process, index) => {
      const truth = hidden.processes[index]!
      expectClose(mean(process.cycleTime), mean(truth.cycleTime), 0.01)
      expect(process.inbound.initialStock).toBe(truth.inbound.initialStock)
      if (truth.changeover) expectClose(mean(process.changeover!), mean(truth.changeover), 0.001)
      if (truth.failures) {
        expectClose(mean(process.failures!.timeBetween), mean(truth.failures.timeBetween), 0.25)
        expectClose(mean(process.failures!.timeToRepair), mean(truth.failures.timeToRepair), 0.25)
      }
    })
  })

  it('folds the drift over the shift into the mean cycle time', () => {
    const effects = { ...NO_EFFECTS, drift: true }
    const { drift } = hiddenLine(sampleLine(), effects)
    const { model } = calibrate(sampleLine(), shifts(10, effects))

    model.processes.forEach((process, index) => {
      const nominal = mean(sampleLine().processes[index]!.cycleTime)
      expectClose(mean(process.cycleTime), nominal * (1 + drift[process.id]! / 2), 0.01)
    })
  })

  it('keeps the nominal stock when the runs carry no stock count', () => {
    const run = simulate(sampleLine(), { seed: 1, durationSeconds: 2000 })
    const uncounted = { ...run, events: run.events.filter((event) => event.kind !== 'counted') }

    const { model, differences } = calibrate(sampleLine(), [uncounted])

    expect(model.processes.map((process) => process.inbound.initialStock)).toEqual([90, 30, 25, 20, 10])
    expect(differences.filter((each) => each.parameter === 'stock')).toEqual([])
  })

  it('keeps the nominal failures of a process that never failed in the runs', () => {
    const quiet = simulate(sampleLine(), { seed: 1, durationSeconds: 60 })
    const { model } = calibrate(sampleLine(), [quiet])
    expect(model.processes[1]!.failures).toEqual(sampleLine().processes[1]!.failures)
  })

  it('keeps the nominal spread when there are too few cycles to tell', () => {
    const short = simulate(sampleLine(), { seed: 1, durationSeconds: 200 })
    const { model } = calibrate(sampleLine(), [short])
    const assembly = model.processes[3]!
    expect(standardDeviation(assembly.cycleTime) / mean(assembly.cycleTime)).toBeCloseTo(8 / 44, 3)
  })
})

describe('calibrate, on a process with two machines', () => {
  const twoBooths = (): LineModel => {
    const line = sampleLine()
    line.processes[2]!.machines = 2
    return line
  }
  const truth = twoBooths()
  truth.processes[2]!.cycleTime = { kind: 'lognormal', mean: 80, sd: 10 }
  truth.processes[2]!.failures = {
    timeBetween: { kind: 'exponential', mean: 3000 },
    timeToRepair: { kind: 'lognormal', mean: 360, sd: 200 },
  }

  const run = simulate(truth, { seed: 3, durationSeconds: 27_000 * 60 })
  const painting = calibrate(twoBooths(), [run]).model.processes[2]!

  it('recovers the cycle time and the failures of one machine', () => {
    expectClose(mean(painting.cycleTime), 80, 0.01)
    expectClose(mean(painting.failures!.timeBetween), 3000, 0.1)
    expectClose(mean(painting.failures!.timeToRepair), 360, 0.1)
  })

  it('leaves the number of machines as the model has it', () => {
    expect(painting.machines).toBe(2)
  })
})
