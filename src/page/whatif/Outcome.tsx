import type { LineModel } from '../../core/model/line.ts'
import { rank, type RankingMeasure, type Trials } from '../../core/scenario/rank.ts'
import { signedPercent } from '../../core/text/table.ts'
import { formatMeasure, MEASURE_LABEL } from '../scenarios/wording.ts'
import styles from './WhatIf.module.css'

interface OutcomeProps {
  line: LineModel
  /** The baseline and the one what-if, tried under the same seeds. */
  trials: Trials
}

const MEASURES: RankingMeasure[] = ['throughput', 'leadTime', 'stock']

/**
 * The baseline and its what-if, measure by measure, as the core compared them: whether a difference is
 * one, and whether the bottleneck moved, is its judgment and not a look at two printed numbers.
 */
export function Outcome({ line, trials }: OutcomeProps) {
  const nameOf = (id: string | null) =>
    id === null ? 'none stands out' : line.processes.find((process) => process.id === id)!.name
  const byMeasure = MEASURES.map((measure) => {
    const ranking = rank(trials, measure)
    return { measure, baseline: ranking.baseline, whatIf: ranking.scenarios[0]! }
  })
  const { baseline, whatIf } = byMeasure[0]!

  return (
    <table className={styles.outcome}>
      <caption className="visually-hidden">Outcome of the what-if</caption>
      <thead>
        <tr>
          <td />
          <th scope="col">Baseline</th>
          <th scope="col">What if</th>
          <th scope="col">Against the baseline</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Bottleneck</th>
          <td>{nameOf(baseline.bottleneck)}</td>
          <td className={whatIf.bottleneckMoved ? styles.moved : undefined}>{nameOf(whatIf.bottleneck)}</td>
          <td>{whatIf.bottleneckMoved ? 'moved' : 'stays'}</td>
        </tr>
        {byMeasure.map(({ measure, baseline, whatIf }) => (
          <tr key={measure}>
            <th scope="row">{MEASURE_LABEL[measure]}</th>
            <td>{formatMeasure(measure, baseline.measures[measure])}</td>
            <td className={whatIf.clear ? styles.moved : undefined}>
              {formatMeasure(measure, whatIf.measures[measure])}
            </td>
            <td>{whatIf.clear ? signedPercent(whatIf.change, 1) : 'no clear difference'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
