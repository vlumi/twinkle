import { describe, expect, it } from 'vitest'
import { coefficientOfVariation, mean } from '../model/distribution.ts'
import { parseLineModel } from '../model/parse.ts'
import { sampleLine } from '../model/sample.ts'
import { appliesTo, applyChanges, availableChanges, type Change } from './scenario.ts'

const line = sampleLine()

describe('availableChanges', () => {
  const available = availableChanges(line)
  const of = (target: string) => available.filter((each) => each.target === target).map((each) => each.lever)

  it('offers the levers of the line as a whole', () => {
    expect(of('line')).toEqual(['batch size', 'demand', 'delivery quantity'])
  })

  it('offers each process the levers it has', () => {
    expect(of('painting')).toEqual([
      'cycle time',
      'changeover',
      'time between failures',
      'time to repair',
      'machines',
      'buffer capacity',
    ])
    expect(of('welding')).toEqual([
      'cycle time',
      'time between failures',
      'time to repair',
      'machines',
      'buffer capacity',
    ])
    expect(of('packing')).toEqual(['cycle time', 'machines', 'buffer capacity'])
  })

  it('offers the capacity of the finished goods buffer', () => {
    expect(of('customer')).toEqual(['buffer capacity'])
  })

  it('gives the current value and its unit', () => {
    expect(available).toContainEqual({ target: 'painting', lever: 'cycle time', value: 42, unit: 'seconds' })
    expect(available).toContainEqual({ target: 'painting', lever: 'buffer capacity', value: 60, unit: 'pieces' })
    expect(available).toContainEqual({ target: 'line', lever: 'demand', value: 480, unit: 'pieces per shift' })
    expect(available).toContainEqual({ target: 'painting', lever: 'machines', value: 1, unit: 'machines' })
  })
})

describe('applyChanges', () => {
  it('leaves the line it was given alone', () => {
    applyChanges(line, [{ target: 'painting', lever: 'cycle time', value: 36 }])
    expect(line).toEqual(sampleLine())
  })

  it('changes nothing when there is nothing to change', () => {
    expect(applyChanges(line, [])).toEqual(line)
  })

  it('moves the mean of a time and keeps the shape of its distribution', () => {
    const changed = applyChanges(line, [{ target: 'painting', lever: 'cycle time', value: 36 }])
    const before = line.processes[2]!.cycleTime
    const after = changed.processes[2]!.cycleTime
    expect(after.kind).toBe(before.kind)
    expect(mean(after)).toBeCloseTo(36)
    expect(coefficientOfVariation(after)).toBeCloseTo(coefficientOfVariation(before))
    expect(changed.processes[1]).toEqual(line.processes[1])
  })

  it('changes changeovers and failures', () => {
    const changed = applyChanges(line, [
      { target: 'painting', lever: 'changeover', value: 120 },
      { target: 'painting', lever: 'time to repair', value: 150 },
      { target: 'painting', lever: 'time between failures', value: 7200 },
    ])
    const painting = changed.processes[2]!
    expect(mean(painting.changeover!)).toBe(120)
    expect(mean(painting.failures!.timeToRepair)).toBeCloseTo(150)
    expect(mean(painting.failures!.timeBetween)).toBe(7200)
  })

  it('adds a machine to a process, and leaves everything else about it as it was', () => {
    const changed = applyChanges(line, [{ target: 'painting', lever: 'machines', value: 2 }])
    expect(changed.processes[2]).toEqual({ ...line.processes[2], machines: 2 })
    expect(() => applyChanges(line, [{ target: 'painting', lever: 'machines', value: 1.5 }])).toThrow('1.5')
  })

  it('shrinks a buffer, and the stock in it with it', () => {
    const changed = applyChanges(line, [{ target: 'stamping', lever: 'buffer capacity', value: 50 }])
    expect(changed.processes[0]!.inbound).toEqual({ capacity: 50, initialStock: 50 })
  })

  it('changes the finished goods buffer', () => {
    const changed = applyChanges(line, [{ target: 'customer', lever: 'buffer capacity', value: 300 }])
    expect(changed.finishedGoods).toEqual({ capacity: 300, initialStock: 60 })
  })

  it('changes the schedule, the demand and the deliveries', () => {
    const changed = applyChanges(line, [
      { target: 'line', lever: 'batch size', value: 10 },
      { target: 'line', lever: 'demand', value: 500 },
      { target: 'line', lever: 'delivery quantity', value: 70 },
    ])
    expect(changed.schedule.batchSize).toBe(10)
    expect(changed.customer.demandPerShift).toBe(500)
    expect(changed.supplier.deliveryQuantity).toBe(70)
  })

  it('makes later changes on top of earlier ones', () => {
    const changed = applyChanges(line, [
      { target: 'painting', lever: 'cycle time', value: 36 },
      { target: 'painting', lever: 'cycle time', value: 40 },
    ])
    expect(mean(changed.processes[2]!.cycleTime)).toBeCloseTo(40)
  })

  it('always gives a valid line', () => {
    const everything: Change[] = availableChanges(line).map((each) => ({
      target: each.target,
      lever: each.lever,
      value: Math.max(1, Math.round(each.value / 2)),
    }))
    const changed = applyChanges(line, everything)
    expect(parseLineModel(JSON.parse(JSON.stringify(changed)))).toMatchObject({ ok: true })
  })

  it.each<[string, Change, string]>([
    [
      'a process the line does not have',
      { target: 'plating', lever: 'cycle time', value: 10 },
      '"plating" has no cycle time',
    ],
    [
      'a lever the process does not have',
      { target: 'packing', lever: 'changeover', value: 10 },
      '"packing" has no changeover',
    ],
    [
      'a lever of a process on the line',
      { target: 'line', lever: 'cycle time', value: 10 },
      '"line" has no cycle time',
    ],
    ['a time of zero', { target: 'painting', lever: 'cycle time', value: 0 }, '0 is not a cycle time'],
    ['half a piece', { target: 'line', lever: 'batch size', value: 2.5 }, '2.5 is not a batch size'],
  ])('refuses %s', (_case, change, message) => {
    expect(() => applyChanges(line, [change])).toThrow(message)
  })
})

describe('appliesTo', () => {
  it('accepts changes the line has levers for', () => {
    expect(appliesTo(line, [{ target: 'painting', lever: 'cycle time', value: 36 }])).toBe(true)
  })

  it('rejects changes it has none for', () => {
    expect(appliesTo(line, [{ target: 'plating', lever: 'cycle time', value: 36 }])).toBe(false)
  })
})
