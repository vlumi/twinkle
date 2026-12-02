import { reportMapNumbers } from '../../core/map/numbers.ts'
import { LineMap } from '../map/LineMap.tsx'
import { SaveScenario } from '../scenarios/SaveScenario.tsx'
import { Prediction } from '../twin/Prediction.tsx'
import { Sources } from '../twin/Sources.tsx'
import type { Twin } from '../twin/useTwin.ts'
import { ChangeList } from './ChangeList.tsx'
import { Outcome } from './Outcome.tsx'
import styles from './WhatIf.module.css'

/** Changes to try on the line, and the line simulated with and without them, map next to map. */
export function WhatIf({ twin }: { twin: Twin }) {
  const { baseline, changes, whatIf, validation, setChanges, saveScenario } = twin
  const { line, simulated } = baseline
  return (
    <section className={styles.section} aria-labelledby="what-if">
      <h2 id="what-if">What if</h2>
      <p className={styles.lead}>
        Change the {validation ? 'calibrated model' : 'nominal model'} and simulate it again with the same seed and
        shifts. The twin ranks what is proposed to it; it does not search.
      </p>
      <ChangeList line={line} changes={changes} onChange={setChanges} />

      {whatIf && (
        <>
          <SaveScenario onSave={saveScenario} />
          <Outcome line={line} trials={whatIf.trials} />
          <Prediction
            model={whatIf.trials.model}
            calibrated={validation !== undefined}
            prediction={whatIf.trials.prediction}
          />
          <div className={styles.pair}>
            <figure>
              <figcaption>Baseline, one of those runs</figcaption>
              <LineMap model={line} columns={[reportMapNumbers(simulated)]} title="Baseline" />
              <Sources reports={[simulated]} />
            </figure>
            <figure>
              <figcaption>What if, the same run with the changes</figcaption>
              <LineMap model={whatIf.line} columns={[reportMapNumbers(whatIf.simulated)]} title="What if" />
              <Sources reports={[whatIf.simulated]} />
            </figure>
          </div>
        </>
      )}
    </section>
  )
}
