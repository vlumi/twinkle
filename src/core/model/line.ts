import type { Distribution } from './distribution.ts'

export const SCHEMA_VERSION = 1

/**
 * One line, one product family: material flows from the supplier through the processes in order and
 * out to the customer. All times are in seconds.
 */
export interface LineModel {
  /** The version of this format; a line written for another is not read as if it were this one. */
  schemaVersion: typeof SCHEMA_VERSION
  name: string
  shiftSeconds: number
  supplier: Supplier
  processes: Process[]
  finishedGoods: Buffer
  customer: Customer
  variants: Variant[]
  schedule: Schedule
}

export interface Supplier {
  name: string
  deliveryInterval: Distribution
  deliveryQuantity: number
}

export interface Process {
  id: string
  name: string
  /** The stock waiting in front of this process; for the first process, the raw material. */
  inbound: Buffer
  cycleTime: Distribution
  /** Paid when the variant changes. Absent: the process does not care which variant it runs. */
  changeover?: Distribution
  /** Absent: the process never breaks down. */
  failures?: Failures
  /** Identical machines working in parallel off the one buffer, each with its own setup and its own breakdowns. Absent: one. */
  machines?: number
  /** At each machine. */
  operators: number
}

export function machinesOf(process: Process): number {
  return process.machines ?? 1
}

/** Breakdowns arrive on the clock, whether the process is running or idle. */
export interface Failures {
  timeBetween: Distribution
  timeToRepair: Distribution
}

export interface Buffer {
  /** Absent: unbounded. */
  capacity?: number
  initialStock: number
}

export interface Customer {
  name: string
  demandPerShift: number
}

/** A member of the product family, with its share of the demand; the shares add up to one. */
export interface Variant {
  id: string
  share: number
}

/**
 * The information flow. The schedule decides the order in which variants enter the line, in batches,
 * and releases work to the pacemaker at takt; every other process runs whenever it has material and room.
 */
export interface Schedule {
  pacemaker: string
  batchSize: number
}
