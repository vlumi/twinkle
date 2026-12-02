import type { LineModel } from '../model/line.ts'
import { CUSTOMER } from '../model/places.ts'
import { formatDuration } from '../text/duration.ts'
import { signedPercent, table } from '../text/table.ts'
import type { Calibration, Difference } from './calibrate.ts'

/** The differences between the nominal and the calibrated model as a table of text. */
export function summarizeCalibration(calibration: Calibration, nominal: LineModel): string {
  const nameOf = new Map(nominal.processes.map((process) => [process.id, process.name]))
  nameOf.set(CUSTOMER, 'Finished goods')

  let previous: string | undefined
  const rows = calibration.differences.map((difference) => {
    const where = difference.where === previous ? '' : nameOf.get(difference.where)!
    previous = difference.where
    return [
      where,
      difference.parameter,
      value(difference, difference.nominal),
      value(difference, difference.calibrated),
      change(difference),
      String(difference.samples),
    ]
  })

  return table([['', '', 'nominal', 'calibrated', 'change', 'samples'], ...rows], [2, 3, 4, 5]).join('\n')
}

function value(difference: Difference, amount: number): string {
  return difference.parameter === 'stock' ? String(amount) : formatDuration(amount)
}

function change(difference: Difference): string {
  if (difference.samples === 0) return 'not seen'
  if (difference.nominal === 0) return difference.calibrated === 0 ? '0 %' : 'new'
  return signedPercent(difference.calibrated / difference.nominal - 1, 1)
}
