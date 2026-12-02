import type { LineModel } from '../../core/model/line.ts'
import { formatDuration } from '../../core/text/duration.ts'
import { percent } from '../../core/text/table.ts'
import { excess, type Comparison, type Measure } from '../../core/validate/compare.ts'
import type { Validation } from '../../core/validate/validate.ts'
import styles from './TwinStatus.module.css'

interface TwinStatusProps {
  line: LineModel
  validation: Validation | undefined
}

/** What the twin is made of and whether it held against the shift it had not seen. */
export function TwinStatus({ line, validation }: TwinStatusProps) {
  if (!validation) {
    return (
      <section className={styles.section} aria-labelledby="twin">
        <h2 id="twin">The twin</h2>
        <p className={styles.verdict}>
          Not validated. Without recorded shifts to calibrate on, what follows is the nominal model and nothing vouches
          for it.
        </p>
      </section>
    )
  }

  const nameOf = (id: string) => line.processes.find((process) => process.id === id)!.name
  const groups: [string, Comparison[]][] = [
    ['Line', validation.overall],
    ...validation.processes.map((process): [string, Comparison[]] => [nameOf(process.id), process.comparisons]),
    ['Finished goods', validation.finishedGoods],
  ]
  const off = groups.flatMap(([where, comparisons]) =>
    comparisons.filter((comparison) => !comparison.holds).map((comparison) => ({ where, comparison })),
  )
  const seeds = validation.calibratedOn.map((origin) => origin.seed)

  return (
    <section className={styles.section} aria-labelledby="twin">
      <h2 id="twin">The twin</h2>
      <p className={styles.verdict}>
        Calibrated on {seeds.length} recorded shifts (seeds {seeds.join(', ')}) and tried against the measured one,
        which it had not seen, with {validation.prediction.replications} simulated shifts, seeds from{' '}
        {validation.prediction.seed}.{' '}
        <strong className={validation.holds ? styles.holds : styles.fails}>
          {validation.holds ? 'Holds.' : 'Does not hold.'}
        </strong>{' '}
        Error score {validation.errorScore.toFixed(2)}, where 1 is the edge of what chance allows.
        {validation.errorLivesAt !== null && <> The error lives at {nameOf(validation.errorLivesAt)}.</>}
      </p>

      {off.length > 0 && (
        <table className={styles.off}>
          <caption>Where the model and the floor disagree</caption>
          <thead>
            <tr>
              <td />
              <td />
              <th scope="col">Measured</th>
              <th scope="col">Predicted</th>
              <th scope="col">Times the tolerance</th>
            </tr>
          </thead>
          <tbody>
            {off.map(({ where, comparison }, index) => (
              <tr key={index}>
                <th scope="row">{where}</th>
                <td>{comparison.measure}</td>
                <td>{amount(comparison.measure, comparison.measured)}</td>
                <td>
                  {amount(comparison.measure, comparison.predicted)} ± {amount(comparison.measure, comparison.spread)}
                </td>
                <td>{excess(comparison).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function amount(measure: Measure, value: number): string {
  switch (measure) {
    case 'lead time':
    case 'wait':
    case 'cycle time':
      return formatDuration(value)
    case 'occupied':
      return percent(value, 1)
    case 'throughput':
    case 'stock':
      return value.toFixed(1)
  }
}
