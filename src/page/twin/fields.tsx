import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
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
 * its bounds. What is typed is reported when it is entered, when the field is left, or after a pause in the
 * typing, so that the digits on the way to a number are not each taken for the number; a step with the
 * arrows is reported at once. A value that cannot stand is marked while it is there and gives way to the
 * last good one when the field is left.
 */
export function NumberField({ label, name, unit, value, min, max, step = 1, onChange }: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value))
  const [reported, setReported] = useState(value)
  if (value !== reported) {
    setReported(value)
    setDraft(String(value))
  }

  const pause = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(pause.current), [])

  const stands = (text: string) => {
    const parsed = Number(text)
    const whole = step % 1 !== 0 || Number.isInteger(parsed)
    return (
      text.trim() !== '' && Number.isFinite(parsed) && whole && parsed >= min && (max === undefined || parsed <= max)
    )
  }
  const valid = stands(draft)

  const report = (text: string) => {
    const next = Number(text)
    if (next === reported) return
    setReported(next)
    onChange(next)
  }
  const settle = () => {
    clearTimeout(pause.current)
    if (valid) report(draft)
    else setDraft(String(reported))
  }

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value
    setDraft(text)
    clearTimeout(pause.current)
    const stepped = !('inputType' in event.nativeEvent)
    if (stepped) {
      if (event.target.validity.valid && text !== '') report(text)
    } else if (stands(text)) {
      pause.current = setTimeout(() => report(text), PAUSE_MILLISECONDS)
    }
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

/** How long the typing has to stop before what was typed is taken for the number. */
const PAUSE_MILLISECONDS = 700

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
