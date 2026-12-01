import type { LineModel } from '../../core/model/line.ts'
import type { Report } from '../../core/run/report.ts'
import { formatDuration } from '../../core/text/duration.ts'
import { percent } from '../../core/text/table.ts'
import styles from './WhatIf.module.css'

interface OutcomeProps {
  line: LineModel
  baseline: Report
  whatIf: Report
}

/** The line and its what-if, measure by measure. The reports are shown as they are: no difference is worked out here. */
export function Outcome({ line, baseline, whatIf }: OutcomeProps) {
  const nameOf = (id: string | null) =>
    id === null ? 'none stands out' : line.processes.find((process) => process.id === id)!.name

  const rows: { measure: string; of: (report: Report) => string }[] = [
    { measure: 'Bottleneck', of: (report) => nameOf(report.bottleneck) },
    { measure: 'Output per shift', of: (report) => report.throughputPerShift.toFixed(1) },
    { measure: 'Lead time', of: (report) => formatDuration(report.leadTimeSeconds) },
    { measure: 'Orders served from stock', of: (report) => percent(report.service.fillRate, 1) },
    { measure: 'Orders left waiting', of: (report) => String(report.service.backlog) },
  ]

  return (
    <table className={styles.outcome}>
      <caption className="visually-hidden">Outcome of the what-if</caption>
      <thead>
        <tr>
          <td />
          <th scope="col">Baseline</th>
          <th scope="col">What if</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ measure, of }) => (
          <tr key={measure}>
            <th scope="row">{measure}</th>
            <td>{of(baseline)}</td>
            <td className={of(whatIf) === of(baseline) ? undefined : styles.moved}>{of(whatIf)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
