import { UsageError } from './files.ts'

/** Runs a command, turning a mistake in how it was called into a message instead of a stack trace. */
export function main(usage: string, command: () => void): void {
  try {
    command()
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    console.error(`${error.message}\n\nusage: ${usage}`)
    process.exitCode = 1
  }
}

export function positiveNumber(value: string, name: string): number {
  const number = Number(value)
  if (!(number > 0)) throw new UsageError(`--${name} takes a positive number, not "${value}"`)
  return number
}

export function seedNumber(value: string): number {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0) throw new UsageError(`--seed takes a whole number, not "${value}"`)
  return number
}

export function positiveInteger(value: string, name: string): number {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) {
    throw new UsageError(`--${name} takes a whole number of at least one, not "${value}"`)
  }
  return number
}
