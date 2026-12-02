import { reportMapNumbers } from '../../core/map/numbers.ts'
import { LineMap } from '../map/LineMap.tsx'
import { SaveScenario } from '../scenarios/SaveScenario.tsx'
import { Prediction } from '../twin/Prediction.tsx'
import { Sources } from '../twin/Sources.tsx'
import type { Twin } from '../twin/useTwin.ts'
import { ChangeList } from './ChangeList.tsx'
import { Outcome } from './Outcome.tsx'
import styles from './WhatIf.module.css'

/** Changes to try on the line, and the line simulated with and without them, on one map. */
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
          <figure className={styles.map}>
            <figcaption>
              The changed line, with one of those runs <span className={styles.before}>before</span> the changes and the
              same run <span className={styles.after}>after</span> them
            </figcaption>
            <LineMap
              model={whatIf.line}
              columns={[
                { kind: 'before', numbers: reportMapNumbers(simulated) },
                { kind: 'after', numbers: reportMapNumbers(whatIf.simulated) },
              ]}
              title="What if"
            />
            <Sources reports={[simulated, whatIf.simulated]} />
          </figure>
        </>
      )}
    </section>
  )
}
