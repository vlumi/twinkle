import type { LineModel } from '../../core/model/line.ts'
import { availableChanges, type AvailableChange, type Change } from '../../core/scenario/scenario.ts'
import { NumberField } from '../twin/fields.tsx'
import toolbar from '../twin/Toolbar.module.css'
import { formatValue, targetName, UNIT_LABEL } from './labels.ts'
import styles from './WhatIf.module.css'

interface ChangeListProps {
  line: LineModel
  changes: Change[]
  onChange: (changes: Change[]) => void
}

const keyOf = (change: Change) => `${change.target}/${change.lever}`

/** The changes being tried, each next to the value it replaces, and a way to add another. */
export function ChangeList({ line, changes, onChange }: ChangeListProps) {
  const available = availableChanges(line)
  const current = new Map(available.map((each) => [keyOf(each), each]))
  const unused = available.filter((each) => !changes.some((change) => keyOf(change) === keyOf(each)))
  const targets = [...new Set(unused.map((each) => each.target))]

  const add = (key: string) => {
    const { target, lever, value } = current.get(key)!
    onChange([...changes, { target, lever, value }])
  }

  return (
    <>
      <ul className={styles.changes} aria-label="Changes">
        {changes.map((change, index) => (
          <ChangeRow
            key={keyOf(change)}
            line={line}
            change={change}
            was={current.get(keyOf(change))!}
            onValue={(value) => onChange(changes.with(index, { ...change, value }))}
            onRemove={() => onChange(changes.toSpliced(index, 1))}
          />
        ))}
      </ul>
      <select className={styles.add} aria-label="Add a change" value="" onChange={(event) => add(event.target.value)}>
        <option value="" disabled>
          Add a change…
        </option>
        {targets.map((target) => (
          <optgroup key={target} label={targetName(line, target)}>
            {unused
              .filter((each) => each.target === target)
              .map((each) => (
                <option key={keyOf(each)} value={keyOf(each)}>
                  {targetName(line, target)}: {each.lever} ({formatValue(each.value, each.unit)})
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </>
  )
}

interface ChangeRowProps {
  line: LineModel
  change: Change
  was: AvailableChange
  onValue: (value: number) => void
  onRemove: () => void
}

function ChangeRow({ line, change, was, onValue, onRemove }: ChangeRowProps) {
  const what = `${targetName(line, change.target)}: ${change.lever}`
  const isTime = was.unit === 'seconds'
  return (
    <li className={styles.change}>
      <span className={styles.what}>{what}</span>
      <span className={styles.was}>was {formatValue(was.value, was.unit)}</span>
      <NumberField
        label="to"
        name={`${what}, ${UNIT_LABEL[was.unit]}`}
        unit={UNIT_LABEL[was.unit]}
        value={change.value}
        min={isTime ? 0.1 : 1}
        step={isTime ? 0.1 : 1}
        onChange={onValue}
      />
      <button className={toolbar.button} type="button" onClick={onRemove} aria-label={`Remove ${what}`}>
        Remove
      </button>
    </li>
  )
}
