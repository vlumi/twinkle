import type { Distribution } from './distribution.ts'
import type { Buffer, Customer, Failures, LineModel, Process, Schedule, Supplier, Variant } from './line.ts'
import { RESERVED_IDS } from './places.ts'

export interface Issue {
  path: string
  message: string
}

export type ParseResult = { ok: true; model: LineModel } | { ok: false; issues: Issue[] }

/** Reads untrusted JSON into a line model, reporting every problem it finds rather than the first. */
export function parseLineModel(input: unknown): ParseResult {
  const issues: Issue[] = []
  const model = readLine(new Scope(input, '', issues))
  if (issues.length === 0) checkLine(model, issues)
  return issues.length === 0 ? { ok: true, model } : { ok: false, issues }
}

type NumberRule = 'positive' | 'nonNegative' | 'positiveInteger' | 'nonNegativeInteger'

const NUMBER_RULES: Record<NumberRule, { accepts: (n: number) => boolean; expected: string }> = {
  positive: { accepts: (n) => n > 0, expected: 'a positive number' },
  nonNegative: { accepts: (n) => n >= 0, expected: 'a non-negative number' },
  positiveInteger: { accepts: (n) => Number.isInteger(n) && n > 0, expected: 'a positive integer' },
  nonNegativeInteger: { accepts: (n) => Number.isInteger(n) && n >= 0, expected: 'a non-negative integer' },
}

/**
 * A JSON object being read, with the path that led to it. A scope over something that is not an object
 * reports that once and then stays silent, so one wrong value does not bury the report under its fields.
 */
class Scope {
  private readonly fields: Record<string, unknown> | undefined
  private readonly path: string
  private readonly issues: Issue[]

  constructor(value: unknown, path: string, issues: Issue[]) {
    this.path = path
    this.issues = issues
    this.fields = isObject(value) ? value : undefined
    if (!this.fields) issues.push({ path: path || '(root)', message: 'expected an object' })
  }

  has(key: string): boolean {
    return this.fields !== undefined && this.fields[key] !== undefined
  }

  text(key: string): string {
    const value = this.fields?.[key]
    if (typeof value === 'string' && value.length > 0) return value
    this.report(key, 'expected a non-empty string')
    return ''
  }

  number(key: string, rule: NumberRule): number {
    const value = this.fields?.[key]
    const { accepts, expected } = NUMBER_RULES[rule]
    if (typeof value === 'number' && Number.isFinite(value) && accepts(value)) return value
    this.report(key, `expected ${expected}`)
    return Number.NaN
  }

  child(key: string): Scope {
    return new Scope(this.fields?.[key], this.pathTo(key), this.fields ? this.issues : [])
  }

  children(key: string): Scope[] {
    const value = this.fields?.[key]
    if (Array.isArray(value) && value.length > 0) {
      return value.map((item, index) => new Scope(item, `${this.pathTo(key)}[${index}]`, this.issues))
    }
    this.report(key, 'expected a non-empty array')
    return []
  }

  report(key: string, message: string): void {
    if (this.fields) this.issues.push({ path: this.pathTo(key), message })
  }

  private pathTo(key: string): string {
    return this.path ? `${this.path}.${key}` : key
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readLine(scope: Scope): LineModel {
  return {
    name: scope.text('name'),
    shiftSeconds: scope.number('shiftSeconds', 'positive'),
    supplier: readSupplier(scope.child('supplier')),
    processes: scope.children('processes').map(readProcess),
    finishedGoods: readBuffer(scope.child('finishedGoods')),
    customer: readCustomer(scope.child('customer')),
    variants: scope.children('variants').map(readVariant),
    schedule: readSchedule(scope.child('schedule')),
  }
}

function readSupplier(scope: Scope): Supplier {
  return {
    name: scope.text('name'),
    deliveryInterval: readDistribution(scope.child('deliveryInterval')),
    deliveryQuantity: scope.number('deliveryQuantity', 'positiveInteger'),
  }
}

function readProcess(scope: Scope): Process {
  return {
    id: scope.text('id'),
    name: scope.text('name'),
    inbound: readBuffer(scope.child('inbound')),
    cycleTime: readDistribution(scope.child('cycleTime')),
    ...(scope.has('changeover') && { changeover: readDistribution(scope.child('changeover')) }),
    ...(scope.has('failures') && { failures: readFailures(scope.child('failures')) }),
    operators: scope.number('operators', 'nonNegativeInteger'),
  }
}

function readFailures(scope: Scope): Failures {
  return {
    timeBetween: readDistribution(scope.child('timeBetween')),
    timeToRepair: readDistribution(scope.child('timeToRepair')),
  }
}

function readBuffer(scope: Scope): Buffer {
  return {
    ...(scope.has('capacity') && { capacity: scope.number('capacity', 'positiveInteger') }),
    initialStock: scope.number('initialStock', 'nonNegativeInteger'),
  }
}

function readCustomer(scope: Scope): Customer {
  return { name: scope.text('name'), demandPerShift: scope.number('demandPerShift', 'positive') }
}

function readVariant(scope: Scope): Variant {
  return { id: scope.text('id'), share: scope.number('share', 'positive') }
}

function readSchedule(scope: Scope): Schedule {
  return { pacemaker: scope.text('pacemaker'), batchSize: scope.number('batchSize', 'positiveInteger') }
}

function readDistribution(scope: Scope): Distribution {
  const kind = scope.has('kind') ? scope.text('kind') : ''
  switch (kind) {
    case 'constant':
      return { kind, value: scope.number('value', 'positive') }
    case 'exponential':
      return { kind, mean: scope.number('mean', 'positive') }
    case 'normal':
    case 'lognormal':
      return { kind, mean: scope.number('mean', 'positive'), sd: scope.number('sd', 'nonNegative') }
    default:
      scope.report('kind', 'expected one of constant, exponential, normal, lognormal')
      return { kind: 'constant', value: Number.NaN }
  }
}

const SHARE_TOLERANCE = 1e-6

/** The rules that span more than one field, checked once the shape is known to be right. */
function checkLine(model: LineModel, issues: Issue[]): void {
  reportDuplicates(
    model.processes.map((process) => process.id),
    'processes',
    issues,
  )
  reportDuplicates(
    model.variants.map((variant) => variant.id),
    'variants',
    issues,
  )

  model.processes.forEach((process, index) => {
    if (RESERVED_IDS.includes(process.id)) {
      issues.push({
        path: `processes[${index}].id`,
        message: `"${process.id}" is reserved, a process needs another id`,
      })
    }
  })

  model.processes.forEach((process, index) => checkBuffer(process.inbound, `processes[${index}].inbound`, issues))
  checkBuffer(model.finishedGoods, 'finishedGoods', issues)

  const totalShare = model.variants.reduce((sum, variant) => sum + variant.share, 0)
  if (Math.abs(totalShare - 1) > SHARE_TOLERANCE) {
    issues.push({ path: 'variants', message: `shares add up to ${totalShare}, expected 1` })
  }

  if (!model.processes.some((process) => process.id === model.schedule.pacemaker)) {
    issues.push({ path: 'schedule.pacemaker', message: `no process has the id "${model.schedule.pacemaker}"` })
  }
}

function reportDuplicates(ids: string[], path: string, issues: Issue[]): void {
  ids.forEach((id, index) => {
    if (ids.indexOf(id) !== index) issues.push({ path: `${path}[${index}].id`, message: `duplicate id "${id}"` })
  })
}

function checkBuffer(buffer: Buffer, path: string, issues: Issue[]): void {
  if (buffer.capacity !== undefined && buffer.initialStock > buffer.capacity) {
    issues.push({ path: `${path}.initialStock`, message: `exceeds the capacity of ${buffer.capacity}` })
  }
}
