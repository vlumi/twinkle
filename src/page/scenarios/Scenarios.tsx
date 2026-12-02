import type { LineModel } from '../../core/model/line.ts'
import { confidenceIn } from '../../core/scenario/confidence.ts'
import type { RankingMeasure, ScenarioOutcome } from '../../core/scenario/rank.ts'
import { signedPercent } from '../../core/text/table.ts'
import { Prediction } from '../twin/Prediction.tsx'
import toolbar from '../twin/Toolbar.module.css'
import type { Twin } from '../twin/useTwin.ts'
import styles from './Scenarios.module.css'
import { describeChange, describeDoubts, formatMeasure, LEVEL_LABEL, MEASURE_LABEL } from './wording.ts'

/** The saved scenarios, best first on the chosen measure, each with where its bottleneck is and how far to believe it. */
export function Scenarios({ twin }: { twin: Twin }) {
  const { line, baseline, validation, ranking, rankingMeasure, unfitScenarios } = twin
  const { setRankingMeasure, setChanges, deleteScenario } = twin
  const nameOf = (id: string | null) =>
    id === null ? 'none stands out' : line.processes.find((process) => process.id === id)!.name

  return (
    <section className={styles.section} aria-labelledby="scenarios">
      <h2 id="scenarios">Scenarios</h2>
      <p className={styles.lead}>
        Saved what-ifs, tried on the {validation ? 'calibrated model' : 'nominal model'} under the same seeds and
        ranked. The order is the answer; the numbers are only as good as the model, and the last column says how good
        that is.
      </p>

      {!ranking && unfitScenarios.length === 0 && (
        <p className={styles.lead}>None saved yet. Try a change above and save it under a name.</p>
      )}

      {unfitScenarios.length > 0 && (
        <ul className={styles.unfit} aria-label="Scenarios that do not fit this line">
          {unfitScenarios.map((scenario) => (
            <li key={scenario.name}>
              <span>
                <strong>{scenario.name}</strong> was saved for a line of this name that it no longer fits, and is not
                ranked.
              </span>
              <button
                className={toolbar.button}
                type="button"
                onClick={() => deleteScenario(scenario.name)}
                aria-label={`Delete ${scenario.name}`}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}

      {ranking && (
        <>
          <label className={styles.measure}>
            Rank on
            <select
              value={rankingMeasure}
              onChange={(event) => setRankingMeasure(event.target.value as RankingMeasure)}
            >
              {Object.entries(MEASURE_LABEL).map(([measure, label]) => (
                <option key={measure} value={measure}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <div className={styles.scroll}>
            <table className={styles.ranking}>
              <caption className="visually-hidden">Scenarios ranked</caption>
              <thead>
                <tr>
                  <th scope="col">Scenario</th>
                  <th scope="col">{MEASURE_LABEL[rankingMeasure]}</th>
                  <th scope="col">Against the baseline</th>
                  <th scope="col">Bottleneck</th>
                  <th scope="col">Confidence</th>
                  <td />
                </tr>
              </thead>
              <tbody>
                {ranking.scenarios.map((outcome) => (
                  <ScenarioRow
                    key={outcome.scenario.name}
                    outcome={outcome}
                    measure={rankingMeasure}
                    bottleneck={nameOf(outcome.bottleneck)}
                    line={baseline.line}
                    confidence={confidenceIn(outcome.scenario, baseline.line, validation, rankingMeasure)}
                    onEdit={() => setChanges(outcome.scenario.changes)}
                    onDelete={() => deleteScenario(outcome.scenario.name)}
                  />
                ))}
                <tr className={styles.baseline}>
                  <th scope="row">Baseline</th>
                  <td>{formatMeasure(rankingMeasure, ranking.baseline.measures[rankingMeasure])}</td>
                  <td />
                  <td>{nameOf(ranking.baseline.bottleneck)}</td>
                  <td />
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <Prediction model={ranking.model} calibrated={validation !== undefined} prediction={ranking.prediction} />
        </>
      )}
    </section>
  )
}

function bottleneckText(outcome: ScenarioOutcome, name: string): string {
  if (outcome.bottleneck === null) return outcome.bottleneckMoved ? 'none stands out any more' : 'none stands out'
  return outcome.bottleneckMoved ? `moves to ${name}` : `stays at ${name}`
}

interface ScenarioRowProps {
  outcome: ScenarioOutcome
  measure: RankingMeasure
  bottleneck: string
  line: LineModel
  confidence: ReturnType<typeof confidenceIn>
  onEdit: () => void
  onDelete: () => void
}

function ScenarioRow({ outcome, measure, bottleneck, line, confidence, onEdit, onDelete }: ScenarioRowProps) {
  const { scenario } = outcome
  return (
    <tr>
      <th scope="row">
        {scenario.name}
        <ul className={styles.changes}>
          {scenario.changes.map((change) => (
            <li key={`${change.target}/${change.lever}`}>{describeChange(change, line)}</li>
          ))}
        </ul>
      </th>
      <td>{formatMeasure(measure, outcome.measures[measure])}</td>
      <td className={outcome.clear ? undefined : styles.unclear}>
        {outcome.clear ? signedPercent(outcome.change, 1) : 'no clear difference'}
      </td>
      <td>{bottleneckText(outcome, bottleneck)}</td>
      <td>
        <span className={styles[confidence.level]}>{LEVEL_LABEL[confidence.level]}</span>
        <ul className={styles.doubts}>
          {describeDoubts(confidence, line).map((doubt, index) => (
            <li key={index}>{doubt}</li>
          ))}
        </ul>
      </td>
      <td>
        <div className={styles.actions}>
          <button className={toolbar.button} type="button" onClick={onEdit} aria-label={`Try ${scenario.name} again`}>
            Try again
          </button>
          <button className={toolbar.button} type="button" onClick={onDelete} aria-label={`Delete ${scenario.name}`}>
            Delete
          </button>
        </div>
      </td>
    </tr>
  )
}
