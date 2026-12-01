import type { Scenario } from '../../core/scenario/scenario.ts'

const keyOf = (lineName: string) => `twinkle:scenarios:${lineName}`

/** The scenarios saved for a line in this browser; none when there are none or the storage cannot be read. */
export function readScenarios(lineName: string): Scenario[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(keyOf(lineName)) ?? '[]')
    return Array.isArray(stored) ? stored.filter(isScenario) : []
  } catch {
    return []
  }
}

/** Scenarios that cannot be stored stay on the page for as long as it is open. */
export function writeScenarios(lineName: string, scenarios: Scenario[]): void {
  try {
    localStorage.setItem(keyOf(lineName), JSON.stringify(scenarios))
  } catch {
    return
  }
}

function isScenario(value: unknown): value is Scenario {
  if (typeof value !== 'object' || value === null) return false
  const { name, changes } = value as Record<string, unknown>
  return (
    typeof name === 'string' &&
    Array.isArray(changes) &&
    changes.every(
      (change: Record<string, unknown> | null) =>
        typeof change?.target === 'string' && typeof change.lever === 'string' && typeof change.value === 'number',
    )
  )
}
