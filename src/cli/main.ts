import { InputError } from '../core/input-error.ts'

/** A mistake in how a command was called. */
export class UsageError extends Error {}

/**
 * Runs a command, turning a mistake in how it was called or in what it was given into a message instead
 * of a stack trace. Anything else is a fault and keeps its trace.
 */
export function main(usage: string, command: () => void): void {
  try {
    command()
  } catch (error) {
    if (!isMistake(error)) throw error
    console.error(`${error.message}\n\nusage: ${usage}`)
    process.exitCode = 1
  }
}

function isMistake(error: unknown): error is Error {
  if (error instanceof UsageError || error instanceof InputError) return true
  const code = error instanceof Error && 'code' in error ? String(error.code) : ''
  return code.startsWith('ERR_PARSE_ARGS')
}

/** Beyond this two seeds would give the same run under different names. */
const LARGEST_SEED = 2 ** 32 - 1

export function positiveNumber(value: string, name: string): number {
  const number = Number(value)
  if (!(number > 0) || !Number.isFinite(number))
    throw new UsageError(`--${name} takes a positive number, not "${value}"`)
  return number
}

export function seedNumber(value: string): number {
  const number = Number(value)
  if (value.trim() === '' || !Number.isInteger(number) || number < 0 || number > LARGEST_SEED) {
    throw new UsageError(`--seed takes a whole number from 0 to ${LARGEST_SEED}, not "${value}"`)
  }
  return number
}

export function positiveInteger(value: string, name: string): number {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) {
    throw new UsageError(`--${name} takes a whole number of at least one, not "${value}"`)
  }
  return number
}
