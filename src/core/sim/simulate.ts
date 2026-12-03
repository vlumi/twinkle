import { fingerprint } from '../model/fingerprint.ts'
import type { LineModel } from '../model/line.ts'
import { batchSequence } from '../model/schedule.ts'
import { CUSTOMER } from '../model/places.ts'
import type { LineEvent, Run } from '../run/run.ts'
import { Clock } from './clock.ts'
import { PerVariant } from './per-variant.ts'
import { Random } from './random.ts'
import { hasRoom, Station, Work, type Item, type Machine } from './station.ts'

export interface SimulationOptions {
  seed: number
  durationSeconds: number
  disturbances?: Disturbances
}

/**
 * What a real line does that a line model has no way to say. The twin simulates without any; the floor
 * is made of them.
 */
export interface Disturbances {
  /** Stretches or shrinks a cycle that starts at this time. */
  cycleFactor?: (process: string, at: number) => number
  /** Groups of processes that share one operator: only one process of a group runs a cycle at a time. */
  sharedOperators?: string[][]
}

export function simulate(model: LineModel, options: SimulationOptions): Run {
  const simulation = new LineSimulation(model, options.seed, options.disturbances)
  return {
    line: model.name,
    model: fingerprint(model),
    source: 'simulation',
    seed: options.seed,
    durationSeconds: options.durationSeconds,
    events: simulation.run(options.durationSeconds),
  }
}

interface Crew {
  members: Station[]
  busy: boolean
}

interface Order {
  id: number
  variant: string
}

class LineSimulation {
  private readonly model: LineModel
  private readonly clock = new Clock()
  private readonly events: LineEvent[] = []
  private readonly stations: Station[]
  private readonly pacemaker: Station
  private readonly crewOf = new Map<Station, Crew>()
  private readonly cycleFactor: (process: string, at: number) => number
  private readonly finishedGoods = new PerVariant<Item>()
  private readonly backlog = new PerVariant<Order>()
  private readonly supply: Random
  private readonly batches: Generator<{ id: string }, never>
  private readonly demand: Generator<{ id: string }, never>
  private batch = { variant: '', left: 0 }
  private items = 0
  private orders = 0
  private releases = 0

  constructor(model: LineModel, seed: number, disturbances: Disturbances = {}) {
    const random = new Random(seed)
    this.model = model
    this.supply = random.stream('supplier')
    this.stations = model.processes.map((process) => new Station(process, random))
    this.pacemaker = this.stations.find((station) => station.process.id === model.schedule.pacemaker)!
    this.batches = batchSequence(model.variants)
    this.demand = batchSequence(model.variants)

    this.cycleFactor = disturbances.cycleFactor ?? (() => 1)
    for (const ids of disturbances.sharedOperators ?? []) {
      const crew: Crew = { members: this.stations.filter((station) => ids.includes(station.process.id)), busy: false }
      for (const member of crew.members) this.crewOf.set(member, crew)
    }
  }

  run(durationSeconds: number): LineEvent[] {
    this.countStock()
    this.everyTakt(0, () => this.release())
    this.everyTakt(1, () => this.order())
    this.scheduleDelivery()
    for (const station of this.stations) {
      for (const machine of station.machines) this.scheduleBreakdown(station, machine)
    }
    for (const station of this.stations.toReversed()) this.tryStart(station)

    this.clock.runUntil(durationSeconds)
    return this.events
  }

  /** The initial stock, laid out from the customer upstream so that it continues into the schedule's sequence. */
  private countStock(): void {
    for (let n = 0; n < this.model.finishedGoods.initialStock; n++) {
      const item = this.newItem()
      this.finishedGoods.push(item.variant, item)
      this.emit({ kind: 'counted', item: item.id, variant: item.variant, before: CUSTOMER })
    }
    for (const station of this.stations.toReversed()) {
      for (let n = 0; n < station.process.inbound.initialStock; n++) {
        const item = this.newItem()
        station.inbound.push(item)
        this.emit({ kind: 'counted', item: item.id, variant: item.variant, before: station.process.id })
      }
    }
  }

  private newItem(): Item {
    if (this.batch.left === 0) {
      this.batch = { variant: this.batches.next().value.id, left: this.model.schedule.batchSize }
    }
    this.batch.left--
    return { id: ++this.items, variant: this.batch.variant }
  }

  /**
   * On every beat of takt from the one given. Beat k falls at k shifts over the demand, exactly, so the beat
   * that closes a shift falls on its end and belongs to the next: a shift has one release per piece of
   * demand, from its first instant, and one order fewer, from its first takt.
   */
  private everyTakt(beat: number, action: () => void): void {
    const time = (beat * this.model.shiftSeconds) / this.model.customer.demandPerShift
    this.clock.at(time, () => {
      action()
      this.everyTakt(beat + 1, action)
    })
  }

  private scheduleDelivery(): void {
    this.clock.after(this.supply.sample(this.model.supplier.deliveryInterval), () => {
      this.deliver()
      this.scheduleDelivery()
    })
  }

  /** What does not fit in the raw material buffer is not delivered. */
  private deliver(): void {
    const first = this.stations[0]!
    for (let n = 0; n < this.model.supplier.deliveryQuantity && first.hasRoom; n++) {
      const item = this.newItem()
      first.inbound.push(item)
      this.emit({ kind: 'arrived', item: item.id, variant: item.variant })
    }
    this.tryStart(first)
  }

  private release(): void {
    this.releases++
    this.tryStart(this.pacemaker)
  }

  private order(): void {
    const order: Order = { id: ++this.orders, variant: this.demand.next().value.id }
    this.emit({ kind: 'ordered', order: order.id, variant: order.variant })

    const last = this.stations.at(-1)!
    const item = this.finishedGoods.shift(order.variant) ?? this.takeHeld(last, order.variant)
    if (!item) {
      this.backlog.push(order.variant, order)
      return
    }
    this.emit({ kind: 'shipped', item: item.id, order: order.id })
    this.tryHandOver(last)
    this.tryStart(last)
  }

  /** A finished piece the last process is holding for want of room is as good as stock to an order for its variant. */
  private takeHeld(last: Station, variant: string): Item | undefined {
    const machine = last.holding.find((each) => each.outgoing!.variant === variant)
    const held = machine?.outgoing
    if (machine) machine.outgoing = undefined
    return held
  }

  private tryStart(station: Station): void {
    const item = station.inbound.peek()
    const found = item && station.machineFor(item)
    if (!item || !found) return
    const { machine } = found
    if (found.changeover) {
      this.changeOver(station, machine, item.variant)
      return this.tryStart(station)
    }
    if (station === this.pacemaker && this.releases === 0) return
    const crew = this.crewOf.get(station)
    if (crew?.busy) return

    if (station === this.pacemaker) this.releases--
    if (crew) crew.busy = true
    station.inbound.shift()
    machine.setup = item.variant
    machine.processing = item
    this.emit({ kind: 'started', ...at(station, machine), item: item.id })
    const seconds =
      station.cycles.sample(station.process.cycleTime) * this.cycleFactor(station.process.id, this.clock.now)
    machine.work = new Work(this.clock, seconds, () => this.finish(station, machine))

    const upstream = this.stations[this.stations.indexOf(station) - 1]
    if (upstream) this.tryHandOver(upstream)
    this.tryStart(station)
  }

  private changeOver(station: Station, machine: Machine, variant: string): void {
    this.emit({ kind: 'changeoverStarted', ...at(station, machine), variant })
    machine.changingTo = variant
    machine.work = new Work(this.clock, station.changeovers.sample(station.process.changeover!), () => {
      machine.work = undefined
      machine.changingTo = undefined
      machine.setup = variant
      this.emit({ kind: 'changeoverFinished', ...at(station, machine) })
      this.tryStart(station)
    })
  }

  /** Breakdowns come on the clock: the time to the next one runs from the last repair, whatever the machine is doing. */
  private scheduleBreakdown(station: Station, machine: Machine): void {
    const failures = station.process.failures
    if (!failures) return
    this.clock.after(machine.failures.sample(failures.timeBetween), () => {
      machine.down = true
      machine.work?.pause()
      this.emit({ kind: 'down', ...at(station, machine) })
      this.clock.after(machine.failures.sample(failures.timeToRepair), () => this.repair(station, machine))
    })
  }

  private repair(station: Station, machine: Machine): void {
    machine.down = false
    this.emit({ kind: 'up', ...at(station, machine) })
    machine.work?.resume()
    this.tryStart(station)
    this.scheduleBreakdown(station, machine)
  }

  private finish(station: Station, machine: Machine): void {
    const item = machine.processing!
    machine.work = undefined
    machine.processing = undefined
    machine.outgoing = item
    machine.heldSince = this.clock.now
    this.emit({ kind: 'finished', ...at(station, machine), item: item.id })
    this.passOperatorOn(station)
    this.tryHandOver(station)
  }

  /** The others who share the operator get the first chance at the next cycle, so that nobody is starved of them. */
  private passOperatorOn(station: Station): void {
    const crew = this.crewOf.get(station)
    if (!crew) return
    crew.busy = false
    for (const member of crew.members) {
      if (member !== station) this.tryStart(member)
    }
  }

  /** Every finished piece the process is holding that there is room for moves on, the longest held first. */
  private tryHandOver(station: Station): void {
    for (const machine of station.holding) {
      if (machine.outgoing && this.handOver(station, machine)) this.tryStart(station)
    }
  }

  private handOver(station: Station, machine: Machine): boolean {
    const item = machine.outgoing!
    const downstream = this.stations[this.stations.indexOf(station) + 1]
    if (downstream) {
      if (!downstream.hasRoom) return false
      downstream.inbound.push(item)
      machine.outgoing = undefined
      this.tryStart(downstream)
      return true
    }
    const order = this.backlog.shift(item.variant)
    if (order) {
      this.emit({ kind: 'shipped', item: item.id, order: order.id })
    } else {
      if (!hasRoom(this.model.finishedGoods, this.finishedGoods.length)) return false
      this.finishedGoods.push(item.variant, item)
    }
    machine.outgoing = undefined
    return true
  }

  private emit(event: DistributiveOmit<LineEvent, 'at'>): void {
    this.events.push({ at: this.clock.now, ...event } as LineEvent)
  }
}

/** Where on the line an event happened: the machine is named only where the process has more than one. */
function at(station: Station, machine: Machine): { process: string; machine?: number } {
  const process = station.process.id
  return station.machines.length > 1 ? { process, machine: machine.number } : { process }
}

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never
