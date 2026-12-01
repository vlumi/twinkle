import { useState, type ChangeEvent } from 'react'
import styles from './Toolbar.module.css'

interface NumberFieldProps {
  label: string
  /** The accessible name, where the visible label alone does not say what the number is. */
  name?: string
  /** Shown after the field. */
  unit?: string
  value: number
  min: number
  max?: number
  step?: number
  onChange: (value: number) => void
}

/**
 * A number input that only reports values it can stand behind: finite, whole where it should be, and within
 * its bounds. What is typed on the way there stays in the field without being passed on.
 */
export function NumberField({ label, name, unit, value, min, max, step = 1, onChange }: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value))
  const [reported, setReported] = useState(value)
  if (value !== reported) {
    setReported(value)
    setDraft(String(value))
  }

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value)
    const next = event.target.valueAsNumber
    const whole = step % 1 !== 0 || Number.isInteger(next)
    if (Number.isFinite(next) && whole && next >= min && (max === undefined || next <= max)) {
      setReported(next)
      onChange(next)
    }
  }
  return (
    <label className={styles.field}>
      {label}
      <input type="number" aria-label={name} value={draft} min={min} max={max} step={step} onChange={change} />
      {unit}
    </label>
  )
}

interface FileButtonProps {
  label: string
  accept: string
  onLoad: (fileName: string, text: string) => void
}

/** A button that opens a file and hands over its name and text. */
export function FileButton({ label, accept, onLoad }: FileButtonProps) {
  const change = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    onLoad(file.name, await file.text())
    input.value = ''
  }
  return (
    <label className={styles.button}>
      {label}
      <input className={styles.file} type="file" accept={accept} onChange={change} />
    </label>
  )
}
