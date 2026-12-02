import type { Report } from '../../core/run/report.ts'
import { formatDuration } from '../../core/text/duration.ts'

/** Where each set of numbers on the map came from, so that it can be made again. */
export function Sources({ reports }: { reports: Report[] }) {
  return (
    <p className="sources">
      {reports.map((report) => (
        <span key={`${report.source}/${report.model}`}>
          <span>
            {report.source === 'floor' ? 'Measured' : 'Simulated'}: {report.line}, seed {report.seed},{' '}
            {formatDuration(report.durationSeconds)}.
          </span>{' '}
          <code title="The fingerprint of the model: the same line with other numbers has another">
            model {report.model.slice(0, 7)}
          </code>
        </span>
      ))}
    </p>
  )
}
