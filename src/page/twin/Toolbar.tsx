import type { FloorEffects } from '../../core/floor/effects.ts'
import { FileButton, NumberField } from './fields.tsx'
import styles from './Toolbar.module.css'
import type { FloorSetting, Twin } from './useTwin.ts'

const EFFECTS: { key: keyof FloorEffects; label: string }[] = [
  { key: 'noise', label: 'Noise' },
  { key: 'drift', label: 'Drift' },
  { key: 'sharedOperator', label: 'Shared operator' },
]

/** The line, the simulation and the floor: what the map's three sets of numbers are made from. */
export function Toolbar({ twin }: { twin: Twin }) {
  const { line, simulation, floor, setSimulation, setFloor, recordShift, loadLine, loadRun } = twin
  return (
    <div className={styles.toolbar}>
      <fieldset className={styles.group}>
        <legend>Line</legend>
        <span>{line.name}</span>
        <FileButton label="Load a line…" accept=".json,application/json" onLoad={loadLine} />
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Simulation</legend>
        <NumberField
          label="Seed"
          value={simulation.seed}
          min={0}
          onChange={(seed) => setSimulation({ ...simulation, seed })}
        />
        <NumberField
          label="Shifts"
          value={simulation.shifts}
          min={1}
          max={100}
          onChange={(shifts) => setSimulation({ ...simulation, shifts })}
        />
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Floor</legend>
        <FloorControls floor={floor} setFloor={setFloor} recordShift={recordShift} />
        <FileButton label="Load a run…" accept=".jsonl" onLoad={loadRun} />
      </fieldset>
    </div>
  )
}

interface FloorControlsProps {
  floor: FloorSetting
  setFloor: (setting: FloorSetting) => void
  recordShift: () => void
}

function FloorControls({ floor, setFloor, recordShift }: FloorControlsProps) {
  if (floor.kind === 'none') {
    return (
      <>
        <span className={styles.note}>No run</span>
        <button className={styles.button} type="button" onClick={recordShift}>
          Record a shift
        </button>
      </>
    )
  }

  if (floor.kind === 'loaded') {
    return (
      <>
        <span>{floor.fileName}</span>
        <button className={styles.button} type="button" onClick={recordShift}>
          Record a shift instead
        </button>
      </>
    )
  }

  return (
    <>
      <NumberField label="Shift seed" value={floor.seed} min={0} onChange={(seed) => setFloor({ ...floor, seed })} />
      {EFFECTS.map(({ key, label }) => (
        <label key={key} className={styles.check}>
          <input
            type="checkbox"
            checked={floor.effects[key]}
            onChange={(event) => setFloor({ ...floor, effects: { ...floor.effects, [key]: event.target.checked } })}
          />
          {label}
        </label>
      ))}
      <button className={styles.button} type="button" onClick={() => setFloor({ kind: 'none' })}>
        Clear
      </button>
    </>
  )
}
