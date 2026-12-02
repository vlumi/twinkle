import { useState, type ChangeEvent, type KeyboardEvent } from 'react'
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
 * its bounds. What is typed stays in the field until it is entered or left, so that the digits on the way to
 * a number are not each taken for the number; a step with the arrows is reported at once. A value that
 * cannot stand is marked while it is there and gives way to the last good one when the field is left.
 */
export function NumberField({ label, name, unit, value, min, max, step = 1, onChange }: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value))
  const [reported, setReported] = useState(value)
  if (value !== reported) {
    setReported(value)
    setDraft(String(value))
  }

  const parsed = Number(draft)
  const whole = step % 1 !== 0 || Number.isInteger(parsed)
  const valid =
    draft.trim() !== '' && Number.isFinite(parsed) && whole && parsed >= min && (max === undefined || parsed <= max)

  const report = (text: string) => {
    const next = Number(text)
    if (next === reported) return
    setReported(next)
    onChange(next)
  }
  const settle = () => (valid ? report(draft) : setDraft(String(reported)))

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value)
    const stepped = !('inputType' in event.nativeEvent)
    if (stepped && event.target.validity.valid && event.target.value !== '') report(event.target.value)
  }
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') settle()
  }

  return (
    <label className={styles.field}>
      {label}
      <input
        type="number"
        aria-label={name}
        aria-invalid={!valid}
        value={draft}
        min={min}
        max={max}
        step={step}
        onChange={change}
        onBlur={settle}
        onKeyDown={keyDown}
      />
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
