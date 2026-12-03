import { describe, expect, it } from 'vitest'
import type { Distribution } from '../model/distribution.ts'
import { fingerprint } from '../model/fingerprint.ts'
import type { LineModel, Process } from '../model/line.ts'
import { nominalNumbers } from '../model/nominal.ts'
import { sampleLine } from '../model/sample.ts'
import { measure } from '../run/measure.ts'
import type { LineEvent } from '../run/run.ts'
import { simulate } from './simulate.ts'

function process(id: string, cycleTime: Distribution, capacity?: number): Process {
  return { id, name: id, inbound: { capacity, initialStock: 0 }, cycleTime, operators: 1 }
}

/**
 * A line that is never short of material or of orders, so that only its processes limit it: a takt of
 * five seconds, for processes that take ten or more.
 */
function saturatedLine(processes: Process[]): LineModel {
  processes[0]!.inbound.capacity = 5
  return {
    schemaVersion: 1,
    name: 'Test line',
    shiftSeconds: 28_800,
    supplier: { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 1 }, deliveryQuantity: 5 },
    processes,
    finishedGoods: { initialStock: 0 },
    customer: { name: 'Customer', demandPerShift: 5760 },
    variants: [{ id: 'v', share: 1 }],
    schedule: { pacemaker: processes[0]!.id, batchSize: 1 },
  }
}

function count(events: LineEvent[], kind: LineEvent['kind']): number {
  return events.filter((event) => event.kind === kind).length
}

describe('simulate', () => {
  it('gives the same run for the same seed', () => {
    const options = { seed: 11, durationSeconds: 10_000 }
    expect(simulate(sampleLine(), options)).toEqual(simulate(sampleLine(), options))
  })

  it('gives another run for another seed', () => {
    const first = simulate(sampleLine(), { seed: 11, durationSeconds: 10_000 })
    const second = simulate(sampleLine(), { seed: 12, durationSeconds: 10_000 })
    expect(first.events).not.toEqual(second.events)
  })

  it('names where the run came from', () => {
    const run = simulate(sampleLine(), { seed: 11, durationSeconds: 100 })
    expect(run).toMatchObject({
      line: 'Bracket line',
      model: fingerprint(sampleLine()),
      source: 'simulation',
      seed: 11,
      durationSeconds: 100,
    })
  })

  it('writes its events in time order, within the duration', () => {
    const { events } = simulate(sampleLine(), { seed: 11, durationSeconds: 10_000 })
    expect(events.every((event, index) => index === 0 || events[index - 1]!.at <= event.at)).toBe(true)
    expect(events.at(-1)!.at).toBeLessThan(10_000)
  })

  it('counts the initial stock where the model puts it', () => {
    const { events } = simulate(sampleLine(), { seed: 11, durationSeconds: 1 })
    const counted = events.filter((event) => event.kind === 'counted')
    expect(counted).toHaveLength(90 + 30 + 25 + 20 + 10 + 60)
    expect(counted.filter((event) => event.before === 'customer')).toHaveLength(60)
    expect(counted.filter((event) => event.before === 'painting')).toHaveLength(25)
  })

  it('sends the variants through in batches', () => {
    const { events } = simulate(sampleLine(), { seed: 11, durationSeconds: 1 })
    const variants = events.flatMap((event) => (event.kind === 'counted' ? [event.variant] : []))
    expect(variants.slice(0, 30)).toEqual(Array(30).fill('left'))
    expect(variants.slice(30, 60)).toEqual(Array(30).fill('right'))
  })

  it('moves a piece through a line of constant times exactly on time', () => {
    const line = saturatedLine([
      process('a', { kind: 'constant', value: 10 }),
      process('b', { kind: 'constant', value: 4 }),
    ])
    line.supplier = { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 100 }, deliveryQuantity: 1 }

    const { events } = simulate(line, { seed: 1, durationSeconds: 150 })

    expect(events.filter((event) => 'item' in event)).toEqual([
      { at: 100, kind: 'arrived', item: 1, variant: 'v' },
      { at: 100, kind: 'started', process: 'a', item: 1 },
      { at: 110, kind: 'finished', process: 'a', item: 1 },
      { at: 110, kind: 'started', process: 'b', item: 1 },
      { at: 114, kind: 'finished', process: 'b', item: 1 },
      { at: 114, kind: 'shipped', item: 1, order: 1 },
    ])
  })

  it('ships from stock when an order finds the variant it asks for', () => {
    const line = saturatedLine([process('a', { kind: 'constant', value: 10 })])
    line.finishedGoods.initialStock = 1
    line.customer.demandPerShift = 288

    const { events } = simulate(line, { seed: 1, durationSeconds: 101 })

    expect(events.filter((event) => event.kind === 'shipped')[0]).toEqual({
      at: 100,
      kind: 'shipped',
      item: 1,
      order: 1,
    })
  })

  it('holds a finished piece in the process while the buffer after it is full', () => {
    const line = saturatedLine([
      process('fast', { kind: 'constant', value: 1 }),
      process('slow', { kind: 'constant', value: 10 }, 3),
    ])

    const run = simulate(line, { seed: 1, durationSeconds: 10_000 })
    const [fast, slow] = measure(run, line).processes

    // Three in the buffer and one finished piece still sitting in the fast process.
    expect(slow!.inbound.stock.max).toBe(4)
    expect(fast!.completed - slow!.completed).toBeLessThanOrEqual(5)
    expect(fast!.timeShares.busy).toBeCloseTo(0.1, 2)
  })

  it('paces the pacemaker at takt when the line could run faster', () => {
    const line = saturatedLine([
      process('a', { kind: 'constant', value: 10 }),
      process('pacemaker', { kind: 'constant', value: 10 }, 5),
    ])
    line.schedule.pacemaker = 'pacemaker'
    line.customer.demandPerShift = 288

    const report = measure(simulate(line, { seed: 1, durationSeconds: 28_800 }), line)

    expect(report.throughputPerShift).toBeCloseTo(288, -1)
    expect(report.processes[1]!.timeShares.busy).toBeCloseTo(0.1, 2)
    expect(report.service.backlog).toBeLessThanOrEqual(1)
  })

  it('loses no piece: what entered is in the line or shipped', () => {
    const line = sampleLine()
    const { events } = simulate(line, { seed: 5, durationSeconds: 27_000 })
    const entered = count(events, 'counted') + count(events, 'arrived')
    const report = measure(
      { line: line.name, model: 'any', source: 'simulation', seed: 5, durationSeconds: 27_000, events },
      line,
    )

    const waiting = [...report.processes.map((each) => each.inbound), report.finishedGoods]
    const inBuffers = waiting.reduce((total, buffer) => total + buffer.stock.series.at(-1)!, 0)
    const inProcess = report.processes.reduce(
      (total, each) =>
        total + events.filter((event) => event.kind === 'started' && event.process === each.id).length - each.completed,
      0,
    )
    expect(inBuffers + inProcess + count(events, 'shipped')).toBe(entered)
  })
})

describe('simulate, the customer', () => {
  function twoVariants(): LineModel {
    const line = saturatedLine([process('a', { kind: 'constant', value: 10 })])
    line.variants = [
      { id: 'left', share: 0.5 },
      { id: 'right', share: 0.5 },
    ]
    line.schedule.batchSize = 2
    line.customer.demandPerShift = 288
    return line
  }

  it.each([7, 11, 13, 480, 600])(
    'orders one piece fewer than the demand of %d in a shift, the last falling on its end',
    (demand) => {
      const line = saturatedLine([process('a', { kind: 'constant', value: 10 })])
      line.customer.demandPerShift = demand

      const { events } = simulate(line, { seed: 1, durationSeconds: 28_800 })

      expect(count(events, 'ordered')).toBe(demand - 1)
      expect(count(simulate(line, { seed: 1, durationSeconds: 28_800 * 3 }).events, 'ordered')).toBe(demand * 3 - 1)
    },
  )

  it('serves a waiting order with the piece it asks for, though finished goods are full of another variant', () => {
    const line = twoVariants()
    line.finishedGoods = { capacity: 1, initialStock: 1 }
    line.customer.demandPerShift = 19.2

    const { events } = simulate(line, { seed: 1, durationSeconds: 6001 })
    const variantOf = new Map(
      events.flatMap((event) => ('variant' in event && 'item' in event ? [[event.item, event.variant]] : [])),
    )
    const orders = new Map(events.flatMap((event) => (event.kind === 'ordered' ? [[event.order, event]] : [])))

    const shipped = events.filter((event) => event.kind === 'shipped')
    expect(shipped).toHaveLength(4)
    for (const shipment of shipped) {
      expect(variantOf.get(shipment.item)).toBe(orders.get(shipment.order)!.variant)
      expect(shipment.at).toBe(orders.get(shipment.order)!.at)
    }
  })

  it('serves each waiting order with the first piece of its variant to be finished', () => {
    const line = twoVariants()
    line.supplier = { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 1000 }, deliveryQuantity: 4 }

    const { events } = simulate(line, { seed: 1, durationSeconds: 1100 })
    const shipped = events.filter((event) => event.kind === 'shipped')

    expect(shipped.map((event) => [event.at, event.item, event.order])).toEqual([
      [1010, 1, 1],
      [1020, 2, 3],
      [1030, 3, 2],
      [1040, 4, 4],
    ])
  })
})

describe('simulate, with breakdowns', () => {
  function failingLine(cycleTime: Distribution, timeBetween: Distribution, timeToRepair: Distribution): LineModel {
    const line = saturatedLine([process('a', cycleTime)])
    line.processes[0]!.failures = { timeBetween, timeToRepair }
    return line
  }

  it('stops a piece where it is and lets it continue after the repair', () => {
    const line = failingLine(
      { kind: 'constant', value: 10 },
      { kind: 'constant', value: 25 },
      { kind: 'constant', value: 5 },
    )
    line.supplier = { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 20 }, deliveryQuantity: 1 }

    const { events } = simulate(line, { seed: 1, durationSeconds: 50 })

    expect(events.filter((event) => 'process' in event)).toEqual([
      { at: 20, kind: 'started', process: 'a', item: 1 },
      { at: 25, kind: 'down', process: 'a' },
      { at: 30, kind: 'up', process: 'a' },
      { at: 35, kind: 'finished', process: 'a', item: 1 },
      { at: 40, kind: 'started', process: 'a', item: 2 },
    ])
  })

  it('starts nothing while the process is down', () => {
    const line = failingLine(
      { kind: 'constant', value: 10 },
      { kind: 'constant', value: 15 },
      { kind: 'constant', value: 30 },
    )
    line.supplier = { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 20 }, deliveryQuantity: 1 }

    const { events } = simulate(line, { seed: 1, durationSeconds: 50 })

    expect(events.filter((event) => 'process' in event)).toEqual([
      { at: 15, kind: 'down', process: 'a' },
      { at: 45, kind: 'up', process: 'a' },
      { at: 45, kind: 'started', process: 'a', item: 1 },
    ])
  })

  it('is down for the share of time the model gives', () => {
    const line = failingLine(
      { kind: 'constant', value: 10 },
      { kind: 'exponential', mean: 900 },
      { kind: 'exponential', mean: 100 },
    )

    const report = measure(simulate(line, { seed: 4, durationSeconds: 2_000_000 }), line)
    const { timeShares, cycleSeconds } = report.processes[0]!

    expect(timeShares.down).toBeCloseTo(0.1, 2)
    expect(timeShares.busy).toBeCloseTo(0.9, 2)
    expect(cycleSeconds).toBeCloseTo(10, 5)
  })
})

describe('simulate, with changeovers', () => {
  function twoVariantLine(): LineModel {
    const line = saturatedLine([process('a', { kind: 'constant', value: 10 })])
    line.processes[0]!.changeover = { kind: 'constant', value: 50 }
    line.variants = [
      { id: 'left', share: 0.5 },
      { id: 'right', share: 0.5 },
    ]
    line.schedule.batchSize = 3
    return line
  }

  it('changes over when the variant changes, and not before the first piece', () => {
    const { events } = simulate(twoVariantLine(), { seed: 1, durationSeconds: 100 })

    expect(events.filter((event) => 'process' in event)).toEqual([
      { at: 1, kind: 'started', process: 'a', item: 1 },
      { at: 11, kind: 'finished', process: 'a', item: 1 },
      { at: 11, kind: 'started', process: 'a', item: 2 },
      { at: 21, kind: 'finished', process: 'a', item: 2 },
      { at: 21, kind: 'started', process: 'a', item: 3 },
      { at: 31, kind: 'finished', process: 'a', item: 3 },
      { at: 31, kind: 'changeoverStarted', process: 'a', variant: 'right' },
      { at: 81, kind: 'changeoverFinished', process: 'a' },
      { at: 81, kind: 'started', process: 'a', item: 4 },
      { at: 91, kind: 'finished', process: 'a', item: 4 },
      { at: 91, kind: 'started', process: 'a', item: 5 },
    ])
  })

  it('runs any variant without a changeover when the process has none', () => {
    const line = twoVariantLine()
    line.processes[0]!.changeover = undefined

    const { events } = simulate(line, { seed: 1, durationSeconds: 1000 })

    expect(count(events, 'changeoverStarted')).toBe(0)
  })

  it('stretches a changeover by the breakdown that interrupts it', () => {
    const line = twoVariantLine()
    line.processes[0]!.failures = {
      timeBetween: { kind: 'constant', value: 41 },
      timeToRepair: { kind: 'constant', value: 7 },
    }

    const { events } = simulate(line, { seed: 1, durationSeconds: 100 })

    expect(events.find((event) => event.kind === 'changeoverFinished')!.at).toBe(31 + 50 + 7)
  })
})

describe('simulate, with disturbances', () => {
  it('scales each cycle by the factor in force when it starts', () => {
    const line = saturatedLine([process('a', { kind: 'constant', value: 10 })])

    const { events } = simulate(line, {
      seed: 1,
      durationSeconds: 100,
      disturbances: { cycleFactor: (_process, at) => (at < 20 ? 1 : 2) },
    })

    const finishes = events.filter((event) => event.kind === 'finished').map((event) => event.at)
    expect(finishes.slice(0, 4)).toEqual([11, 21, 41, 61])
  })

  it('lets only one of the processes that share an operator run at a time, in turns', () => {
    const line = saturatedLine([
      process('a', { kind: 'constant', value: 10 }),
      process('b', { kind: 'constant', value: 10 }, 5),
    ])

    const { events } = simulate(line, {
      seed: 1,
      durationSeconds: 60,
      disturbances: { sharedOperators: [['a', 'b']] },
    })

    expect(events.flatMap((event) => (event.kind === 'started' ? [`${event.at} ${event.process}`] : []))).toEqual([
      '1 a',
      '11 b',
      '21 a',
      '31 b',
      '41 a',
      '51 b',
    ])
  })
})

describe('simulate, against the nominal numbers', () => {
  it('runs a saturated process at its nominal capacity, changeovers and breakdowns included', () => {
    const line = saturatedLine([process('a', { kind: 'lognormal', mean: 40, sd: 6 })])
    line.processes[0]!.changeover = { kind: 'constant', value: 300 }
    line.processes[0]!.failures = {
      timeBetween: { kind: 'exponential', mean: 3600 },
      timeToRepair: { kind: 'lognormal', mean: 300, sd: 150 },
    }
    line.variants = [
      { id: 'left', share: 0.6 },
      { id: 'right', share: 0.4 },
    ]
    line.schedule.batchSize = 30

    const report = measure(simulate(line, { seed: 8, durationSeconds: 1_500_000 }), line)

    expect(report.throughputPerShift / nominalNumbers(line).processes[0]!.capacityPerShift).toBeCloseTo(1, 1)
  })

  it('finds the bottleneck of the sample line where the nominal numbers put it', () => {
    const line = sampleLine()
    const report = measure(simulate(line, { seed: 8, durationSeconds: 27_000 * 20 }), line)
    expect(report.bottleneck).toBe(nominalNumbers(line).bottleneck)
  })
})

describe('simulate, against queueing theory', () => {
  it('reproduces the M/M/1 queue', () => {
    const arrivalSeconds = 100
    const serviceSeconds = 80
    const line = saturatedLine([process('server', { kind: 'exponential', mean: serviceSeconds })])
    line.processes[0]!.inbound.capacity = undefined
    line.supplier.deliveryInterval = { kind: 'exponential', mean: arrivalSeconds }
    line.supplier.deliveryQuantity = 1
    line.customer.demandPerShift = 2880

    const report = measure(simulate(line, { seed: 2026, durationSeconds: 10_000_000 }), line)
    const server = report.processes[0]!

    const utilization = serviceSeconds / arrivalSeconds
    const waitInQueue = (utilization * serviceSeconds) / (1 - utilization)
    const lengthOfQueue = utilization ** 2 / (1 - utilization)
    expect(server.timeShares.busy / utilization).toBeCloseTo(1, 1)
    expect(server.cycleSeconds / serviceSeconds).toBeCloseTo(1, 1)
    expect(server.inbound.waitingSeconds / waitInQueue).toBeCloseTo(1, 1)
    expect(server.inbound.stock.mean / lengthOfQueue).toBeCloseTo(1, 1)
  })

  it('finds no bottleneck in a balanced line', () => {
    const cycleTime: Distribution = { kind: 'exponential', mean: 30 }
    const line = saturatedLine([process('a', cycleTime), process('b', cycleTime, 5), process('c', cycleTime, 5)])

    const report = measure(simulate(line, { seed: 3, durationSeconds: 1_000_000 }), line)

    expect(report.bottleneck).toBeNull()
  })

  it('finds the slow process in the middle, and runs the line at its pace', () => {
    const line = saturatedLine([
      process('a', { kind: 'exponential', mean: 30 }),
      process('b', { kind: 'exponential', mean: 45 }, 5),
      process('c', { kind: 'exponential', mean: 30 }, 5),
    ])

    const report = measure(simulate(line, { seed: 3, durationSeconds: 1_000_000 }), line)

    expect(report.bottleneck).toBe('b')
    expect(report.processes[1]!.timeShares.busy).toBeGreaterThan(0.9)
    expect(report.throughputPerShift).toBeLessThan(28_800 / 45)
    expect(report.throughputPerShift).toBeGreaterThan((28_800 / 45) * 0.9)
  })
})

describe('simulate, with machines in parallel', () => {
  function parallelLine(machines: number, cycleSeconds = 10): LineModel {
    const line = saturatedLine([process('a', { kind: 'constant', value: cycleSeconds })])
    line.processes[0]!.machines = machines
    return line
  }

  it('works a piece on each machine at once, and says which', () => {
    const { events } = simulate(parallelLine(2), { seed: 1, durationSeconds: 16 })

    expect(events.filter((event) => 'process' in event)).toEqual([
      { at: 1, kind: 'started', process: 'a', machine: 1, item: 1 },
      { at: 5, kind: 'started', process: 'a', machine: 2, item: 2 },
      { at: 11, kind: 'finished', process: 'a', machine: 1, item: 1 },
      { at: 11, kind: 'started', process: 'a', machine: 1, item: 3 },
      { at: 15, kind: 'finished', process: 'a', machine: 2, item: 2 },
      { at: 15, kind: 'started', process: 'a', machine: 2, item: 4 },
    ])
  })

  it('names no machine where the process has one', () => {
    const { events } = simulate(parallelLine(1), { seed: 1, durationSeconds: 100 })
    expect(events.some((event) => 'machine' in event)).toBe(false)
  })

  it('makes twice as much on two machines as on one', () => {
    const output = (machines: number) => {
      const line = parallelLine(machines, 15)
      return measure(simulate(line, { seed: 1, durationSeconds: 100_000 }), line).throughputPerShift
    }
    expect(output(2) / output(1)).toBeCloseTo(2, 2)
  })

  it('counts the load of a process over all its machines', () => {
    const line = parallelLine(4, 15)
    const report = measure(simulate(line, { seed: 1, durationSeconds: 100_000 }), line)
    expect(report.processes[0]!.timeShares.busy).toBeCloseTo(0.75, 2)
    expect(report.processes[0]!.cycleSeconds).toBeCloseTo(15, 5)
  })

  it('breaks its machines down one by one, and keeps working on the others', () => {
    const line = parallelLine(2)
    line.processes[0]!.failures = {
      timeBetween: { kind: 'exponential', mean: 900 },
      timeToRepair: { kind: 'exponential', mean: 100 },
    }

    const run = simulate(line, { seed: 4, durationSeconds: 1_000_000 })
    const down = new Set<number>()
    let startedBesideABreakdown = 0
    let bothDown = 0
    for (const event of run.events) {
      if (event.kind === 'down') down.add(event.machine!)
      if (event.kind === 'up') down.delete(event.machine!)
      if (event.kind === 'down' && down.size === 2) bothDown++
      if (event.kind === 'started' && down.size === 1) startedBesideABreakdown++
    }

    expect(startedBesideABreakdown).toBeGreaterThan(1000)
    expect(bothDown).toBeGreaterThan(0)
    expect(measure(run, line).processes[0]!.timeShares.down).toBeCloseTo(0.1, 2)
  })

  it('changes a machine over for the variant that comes next, each machine on its own', () => {
    const line = parallelLine(2)
    line.processes[0]!.changeover = { kind: 'constant', value: 50 }
    line.variants = [
      { id: 'left', share: 0.5 },
      { id: 'right', share: 0.5 },
    ]
    line.schedule.batchSize = 3

    const { events } = simulate(line, { seed: 1, durationSeconds: 70 })

    expect(events.filter((event) => 'process' in event)).toEqual([
      { at: 1, kind: 'started', process: 'a', machine: 1, item: 1 },
      { at: 5, kind: 'started', process: 'a', machine: 2, item: 2 },
      { at: 11, kind: 'finished', process: 'a', machine: 1, item: 1 },
      { at: 11, kind: 'started', process: 'a', machine: 1, item: 3 },
      { at: 15, kind: 'finished', process: 'a', machine: 2, item: 2 },
      { at: 15, kind: 'changeoverStarted', process: 'a', machine: 2, variant: 'right' },
      { at: 21, kind: 'finished', process: 'a', machine: 1, item: 3 },
      { at: 21, kind: 'changeoverStarted', process: 'a', machine: 1, variant: 'right' },
      { at: 65, kind: 'changeoverFinished', process: 'a', machine: 2 },
      { at: 65, kind: 'started', process: 'a', machine: 2, item: 4 },
    ])
  })

  it('does not change a second machine over for the one piece that is waiting', () => {
    const line = parallelLine(2, 40)
    line.processes[0]!.changeover = { kind: 'constant', value: 50 }
    line.variants = [
      { id: 'left', share: 0.5 },
      { id: 'right', share: 0.5 },
    ]
    line.schedule.batchSize = 2
    line.supplier = { name: 'Supplier', deliveryInterval: { kind: 'constant', value: 30 }, deliveryQuantity: 1 }

    const { events } = simulate(line, { seed: 1, durationSeconds: 115 })

    expect(count(events, 'changeoverStarted')).toBe(1)
  })

  it('loses no piece and makes none twice', () => {
    const line = sampleLine()
    line.processes[2]!.machines = 2
    line.processes[3]!.machines = 3
    const { events } = simulate(line, { seed: 3, durationSeconds: 100_000 })

    const itemsOf = (kind: 'started' | 'finished' | 'shipped', process?: string) =>
      events.flatMap((event) =>
        event.kind === kind && (!('process' in event) || event.process === process) ? [event.item] : [],
      )
    for (const [id, machines] of [
      ['painting', 2],
      ['assembly', 3],
    ] as const) {
      const started = itemsOf('started', id)
      const underWay = started.length - itemsOf('finished', id).length
      expect(new Set(started).size).toBe(started.length)
      expect(underWay).toBeGreaterThanOrEqual(0)
      expect(underWay).toBeLessThanOrEqual(machines)
    }
    expect(new Set(itemsOf('shipped')).size).toBe(itemsOf('shipped').length)
  })
})
