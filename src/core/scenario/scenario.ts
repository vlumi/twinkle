import { InputError } from '../input-error.ts'
import { mean, scaled, type Distribution } from '../model/distribution.ts'
import { machinesOf, type Buffer, type LineModel, type Process } from '../model/line.ts'
import { CUSTOMER, LINE } from '../model/places.ts'

export type LeverId =
  | 'cycle time'
  | 'changeover'
  | 'time between failures'
  | 'time to repair'
  | 'machines'
  | 'buffer capacity'
  | 'batch size'
  | 'demand'
  | 'delivery quantity'

/** One thing about a line that a person might propose to change, set to a new value. */
export interface Change {
  /** A process id, the customer for the finished goods buffer, or the line. */
  target: string
  lever: LeverId
  /** Seconds for a time, which keeps the shape of its distribution; a count otherwise. */
  value: number
}

/** A what-if: a named set of changes to try on a line. */
export interface Scenario {
  name: string
  changes: Change[]
}

/** A lever where it exists on a line, with the value it has now. */
export interface AvailableChange extends Change {
  unit: Unit
}

export type Unit = 'seconds' | 'machines' | 'pieces' | 'pieces per shift'

interface Lever {
  id: LeverId
  unit: Unit
  /** The current value on the target, or undefined when the target has no such lever. */
  read: (model: LineModel, target: string) => number | undefined
  write: (model: LineModel, target: string, value: number) => LineModel
}

const LEVERS: Lever[] = [
  timeOfProcess(
    'cycle time',
    (process) => process.cycleTime,
    (process, cycleTime) => ({ ...process, cycleTime }),
  ),
  timeOfProcess(
    'changeover',
    (process) => process.changeover,
    (process, changeover) => ({ ...process, changeover }),
  ),
  timeOfProcess(
    'time between failures',
    (process) => process.failures?.timeBetween,
    (process, timeBetween) => ({ ...process, failures: { ...process.failures!, timeBetween } }),
  ),
  timeOfProcess(
    'time to repair',
    (process) => process.failures?.timeToRepair,
    (process, timeToRepair) => ({ ...process, failures: { ...process.failures!, timeToRepair } }),
  ),
  {
    id: 'machines',
    unit: 'machines',
    read: (model, target) => {
      const process = processOf(model, target)
      return process && machinesOf(process)
    },
    write: (model, target, machines) => withProcess(model, target, (process) => ({ ...process, machines })),
  },
  {
    id: 'buffer capacity',
    unit: 'pieces',
    read: (model, target) => bufferOf(model, target)?.capacity,
    write: (model, target, capacity) =>
      withBuffer(model, target, (buffer) => ({ capacity, initialStock: Math.min(buffer.initialStock, capacity) })),
  },
  ofLine(
    'batch size',
    'pieces',
    (model) => model.schedule.batchSize,
    (model, batchSize) => ({
      ...model,
      schedule: { ...model.schedule, batchSize },
    }),
  ),
  ofLine(
    'demand',
    'pieces per shift',
    (model) => model.customer.demandPerShift,
    (model, demandPerShift) => ({
      ...model,
      customer: { ...model.customer, demandPerShift },
    }),
  ),
  ofLine(
    'delivery quantity',
    'pieces',
    (model) => model.supplier.deliveryQuantity,
    (model, deliveryQuantity) => ({
      ...model,
      supplier: { ...model.supplier, deliveryQuantity },
    }),
  ),
]

/** Every lever the line has, on every target that has it, with its current value. */
export function availableChanges(model: LineModel): AvailableChange[] {
  const targets = [LINE, ...model.processes.map((process) => process.id), CUSTOMER]
  return targets.flatMap((target) =>
    LEVERS.flatMap((lever) => {
      const value = lever.read(model, target)
      return value === undefined ? [] : [{ target, lever: lever.id, value, unit: lever.unit }]
    }),
  )
}

/** The line with the changes made, in order. A change the line has no lever for, or to a value that makes no sense, is an error. */
export function applyChanges(model: LineModel, changes: Change[]): LineModel {
  return changes.reduce((line, change) => {
    const lever = LEVERS.find((each) => each.id === change.lever)
    if (!lever || lever.read(line, change.target) === undefined) {
      throw new InputError(`"${change.target}" has no ${change.lever} to change`)
    }
    const whole = lever.unit === 'seconds' || Number.isInteger(change.value)
    if (!(change.value > 0) || !whole) {
      throw new InputError(`${change.value} is not a ${change.lever} for "${change.target}"`)
    }
    return lever.write(line, change.target, change.value)
  }, model)
}

/** Whether the changes can be made on this line: a scenario saved for one line may not fit another. */
export function appliesTo(model: LineModel, changes: Change[]): boolean {
  try {
    applyChanges(model, changes)
    return true
  } catch {
    return false
  }
}

function timeOfProcess(
  id: LeverId,
  read: (process: Process) => Distribution | undefined,
  write: (process: Process, distribution: Distribution) => Process,
): Lever {
  return {
    id,
    unit: 'seconds',
    read: (model, target) => {
      const process = processOf(model, target)
      const distribution = process && read(process)
      return distribution && mean(distribution)
    },
    write: (model, target, seconds) =>
      withProcess(model, target, (process) => {
        const distribution = read(process)!
        return write(process, scaled(distribution, seconds / mean(distribution)))
      }),
  }
}

function processOf(model: LineModel, target: string): Process | undefined {
  return model.processes.find((process) => process.id === target)
}

function withProcess(model: LineModel, target: string, change: (process: Process) => Process): LineModel {
  return {
    ...model,
    processes: model.processes.map((process) => (process.id === target ? change(process) : process)),
  }
}

function ofLine(
  id: LeverId,
  unit: Unit,
  read: (model: LineModel) => number,
  write: (model: LineModel, value: number) => LineModel,
): Lever {
  return {
    id,
    unit,
    read: (model, target) => (target === LINE ? read(model) : undefined),
    write: (model, _target, value) => write(model, value),
  }
}

function bufferOf(model: LineModel, target: string): Buffer | undefined {
  if (target === CUSTOMER) return model.finishedGoods
  return processOf(model, target)?.inbound
}

function withBuffer(model: LineModel, target: string, change: (buffer: Buffer) => Buffer): LineModel {
  if (target === CUSTOMER) return { ...model, finishedGoods: change(model.finishedGoods) }
  return withProcess(model, target, (process) => ({ ...process, inbound: change(process.inbound) }))
}
