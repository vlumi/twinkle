import { useState, type FormEvent } from 'react'
import toolbar from '../twin/Toolbar.module.css'
import styles from './Scenarios.module.css'

/** Names the changes being tried and keeps them as a scenario. */
export function SaveScenario({ onSave }: { onSave: (name: string) => void }) {
  const [name, setName] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim() === '') return
    onSave(name.trim())
    setName('')
  }
  return (
    <form className={styles.save} onSubmit={submit}>
      <label>
        Scenario name
        <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <button className={toolbar.button} type="submit" disabled={name.trim() === ''}>
        Save as a scenario
      </button>
    </form>
  )
}
