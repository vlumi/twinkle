import { InputError } from '../input-error.ts'
import { machinesOf, type LineModel } from '../model/line.ts'
import type { BufferReport, ProcessReport, Report, TimeShares } from './report.ts'
import { sum } from '../stats/moments.ts'
import { CUSTOMER } from '../model/places.ts'
import { originOf, type AtProcess, type LineEvent, type Run } from './run.ts'
import { Mean, ProcessTime, StockLevel } from './tally.ts'

export interface MeasureOptions {
  stockSampleSeconds?: number
}

/** Two processes whose occupied shares are closer than this are not told apart as bottlenecks. */
const BOTTLENECK_MARGIN = 0.02

/** A line keeps up with demand when the pieces it made fall short of the orders by less than this share. */
const DEMAND_MARGIN = 0.02

export function measure(run: Run, model: LineModel, options: MeasureOptions = {}): Report {
  const stockSampleSeconds = options.stockSampleSeconds ?? 300
  const stages = model.processes.map((process) => new Stage(process.id, machinesOf(process), stockSampleSeconds))
  const finishedGoods = new Waiting(stockSampleSeconds)
  const orders = new Orders()

  const stageOf = new Map(stages.map((stage, index) => [stage.id, index]))
  const stage = (process: string): Stage => {
    const index = stageOf.get(process)
    if (index === undefined) throw new InputError(`the run mentions "${process}", which the line does not have`)
    return stages[index]!
  }
  const machine = (event: AtProcess): MachineTime => stage(event.process).machine(event.machine)
  const waitingBefore = (place: string): Waiting => (place === CUSTOMER ? finishedGoods : stage(place).inbound)
  const waitingAfter = (process: string): Waiting => stages[stageOf.get(process)! + 1]?.inbound ?? finishedGoods

  const handle: { [Kind in LineEvent['kind']]: (event: Extract<LineEvent, { kind: Kind }>) => void } = {
    counted: (event) => waitingBefore(event.before).enter(event.item, event.at),
    arrived: (event) => stages[0]!.inbound.enter(event.item, event.at),
    started: (event) => {
      stage(event.process).inbound.leave(event.item, event.at)
      machine(event).start(event.at)
    },
    finished: (event) => {
      machine(event).finish(event.at)
      waitingAfter(event.process).enter(event.item, event.at)
    },
    changeoverStarted: (event) => machine(event).startChangeover(event.at),
    changeoverFinished: (event) => machine(event).finishChangeover(event.at),
    down: (event) => machine(event).set('down', true, event.at),
    up: (event) => machine(event).set('down', false, event.at),
    ordered: (event) => orders.place(event.order, event.at),
    shipped: (event) => {
      finishedGoods.leave(event.item, event.at)
      orders.ship(event.order, event.at)
    },
  }
  for (const event of run.events) (handle[event.kind] as (event: LineEvent) => void)(event)

  const processes = stages.map((each) => each.report(run.durationSeconds))
  const finishedGoodsReport = finishedGoods.report(run.durationSeconds)
  const valueAddedSeconds = sum(processes.map((process) => process.cycleSeconds))
  const waitingSeconds = sum(processes.map((process) => process.inbound.waitingSeconds))

  return {
    ...originOf(run),
    throughputPerShift: (processes.at(-1)!.completed * model.shiftSeconds) / run.durationSeconds,
    leadTimeSeconds: waitingSeconds + finishedGoodsReport.waitingSeconds + valueAddedSeconds,
    valueAddedSeconds,
    processes,
    finishedGoods: finishedGoodsReport,
    service: orders.report(processes.at(-1)!.completed),
    bottleneck: bottleneck(processes),
    stockSampleSeconds,
  }
}

/**
 * The items waiting in one place: how many over time, and how long a piece waits there. The wait is the
 * time all pieces together spent waiting over the pieces that left, which is Little's law on the run itself.
 * The mean over the pieces that left would leave out those still waiting at the end, the ones that waited longest.
 */
class Waiting {
  private readonly present = new Set<number>()
  private readonly stock: StockLevel
  private left = 0

  constructor(stockSampleSeconds: number) {
    this.stock = new StockLevel(stockSampleSeconds)
  }

  enter(item: number, at: number): void {
    this.present.add(item)
    this.stock.change(at, 1)
  }

  /** An item never seen entering was here before the run began: it leaves no wait and no stock behind. */
  leave(item: number, at: number): void {
    if (!this.present.delete(item)) return
    this.left++
    this.stock.change(at, -1)
  }

  report(durationSeconds: number): BufferReport {
    const stock = this.stock.report(durationSeconds)
    return { waitingSeconds: this.left === 0 ? 0 : this.stock.pieceSeconds / this.left, stock }
  }
}

/** A process, as the sum of its machines: its time is the time of all of them, shared out by what they did. */
class Stage {
  readonly id: string
  readonly inbound: Waiting
  private readonly machines: MachineTime[]

  constructor(id: string, machines: number, stockSampleSeconds: number) {
    this.id = id
    this.inbound = new Waiting(stockSampleSeconds)
    this.machines = Array.from({ length: machines }, () => new MachineTime())
  }

  machine(number = 1): MachineTime {
    const machine = this.machines[number - 1]
    if (!machine) {
      throw new InputError(`the run mentions machine ${number} of "${this.id}", which has ${this.machines.length}`)
    }
    return machine
  }

  report(durationSeconds: number): ProcessReport {
    for (const machine of this.machines) machine.time.advance(durationSeconds)
    const cycles = Mean.of(this.machines.map((machine) => machine.cycle))
    const share = (activity: keyof TimeShares) =>
      sum(this.machines.map((machine) => machine.time.secondsOf(activity))) / (durationSeconds * this.machines.length)
    return {
      id: this.id,
      inbound: this.inbound.report(durationSeconds),
      completed: cycles.count,
      cycleSeconds: cycles.value,
      changeoverSeconds: Mean.of(this.machines.map((machine) => machine.changeover)).value,
      timeShares: { busy: share('busy'), changeover: share('changeover'), down: share('down'), idle: share('idle') },
    }
  }
}

class MachineTime {
  readonly time = new ProcessTime()
  readonly cycle = new Mean()
  readonly changeover = new Mean()
  private busyAtStart = 0
  private changingAtStart = 0

  start(at: number): void {
    this.set('processing', true, at)
    this.busyAtStart = this.time.secondsOf('busy')
  }

  finish(at: number): void {
    this.set('processing', false, at)
    this.cycle.add(this.time.secondsOf('busy') - this.busyAtStart)
  }

  startChangeover(at: number): void {
    this.set('changing', true, at)
    this.changingAtStart = this.time.secondsOf('changeover')
  }

  finishChangeover(at: number): void {
    this.set('changing', false, at)
    this.changeover.add(this.time.secondsOf('changeover') - this.changingAtStart)
  }

  set(flag: 'processing' | 'changing' | 'down', value: boolean, at: number): void {
    this.time.advance(at)
    this.time[flag] = value
  }
}

class Orders {
  private readonly placedAt = new Map<number, number>()
  private placed = 0
  private fromStock = 0

  place(order: number, at: number): void {
    this.placedAt.set(order, at)
    this.placed++
  }

  ship(order: number, at: number): void {
    if (this.placedAt.get(order) === at) this.fromStock++
    this.placedAt.delete(order)
  }

  report(made: number): Report['service'] {
    return {
      orders: this.placed,
      fillRate: this.placed === 0 ? 1 : this.fromStock / this.placed,
      backlog: this.placedAt.size,
      keepsUp: made >= this.placed * (1 - DEMAND_MARGIN),
    }
  }
}

function bottleneck(processes: ProcessReport[]): string | null {
  const [first, second] = processes.toSorted((a, b) => occupied(b.timeShares) - occupied(a.timeShares))
  if (!first) return null
  if (second && occupied(first.timeShares) - occupied(second.timeShares) < BOTTLENECK_MARGIN) return null
  return first.id
}

function occupied(shares: TimeShares): number {
  return shares.busy + shares.changeover + shares.down
}
