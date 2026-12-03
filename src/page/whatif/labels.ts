import type { LineModel } from '../../core/model/line.ts'
import { CUSTOMER, LINE } from '../../core/model/places.ts'
import type { Unit } from '../../core/scenario/scenario.ts'
import { formatDuration } from '../../core/text/duration.ts'

/** The name a person knows a target of change by. */
export function targetName(model: LineModel, target: string): string {
  if (target === LINE) return 'Line'
  if (target === CUSTOMER) return 'Finished goods'
  return model.processes.find((process) => process.id === target)?.name ?? target
}

export const UNIT_LABEL: Record<Unit, string> = {
  seconds: 's',
  machines: 'machines',
  pieces: 'pieces',
  'pieces per shift': 'per shift',
}

export function formatValue(value: number, unit: Unit): string {
  if (unit === 'seconds') return formatDuration(value)
  if (value === 1 && unit === 'pieces') return '1 piece'
  if (value === 1 && unit === 'machines') return '1 machine'
  return `${value} ${UNIT_LABEL[unit]}`
}
