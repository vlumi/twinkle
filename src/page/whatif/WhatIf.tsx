import { reportMapNumbers } from '../../core/map/numbers.ts'
import { LineMap } from '../map/LineMap.tsx'
import type { Twin } from '../twin/useTwin.ts'
import { ChangeList } from './ChangeList.tsx'
import { Outcome } from './Outcome.tsx'
import styles from './WhatIf.module.css'

/** Changes to try on the line, and the line simulated with and without them, map next to map. */
export function WhatIf({ twin }: { twin: Twin }) {
  const { line, changes, whatIf, simulated, setChanges } = twin
  return (
    <section className={styles.section} aria-labelledby="what-if">
      <h2 id="what-if">What if</h2>
      <p className={styles.lead}>
        Change the line and simulate it again with the same seed and shifts. The twin ranks what is proposed to it; it
        does not search.
      </p>
      <ChangeList line={line} changes={changes} onChange={setChanges} />

      {whatIf && (
        <>
          <Outcome line={line} baseline={simulated} whatIf={whatIf.simulated} />
          <div className={styles.pair}>
            <figure>
              <figcaption>Baseline</figcaption>
              <LineMap model={line} columns={[reportMapNumbers(simulated)]} title="Baseline" />
            </figure>
            <figure>
              <figcaption>What if</figcaption>
              <LineMap model={whatIf.line} columns={[reportMapNumbers(whatIf.simulated)]} title="What if" />
            </figure>
          </div>
        </>
      )}
    </section>
  )
}
