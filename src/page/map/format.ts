import type { NumbersSource } from '../../core/map/numbers.ts'

export const SOURCE_LABEL: Record<NumbersSource, string> = {
  nominal: 'nominal',
  simulated: 'simulated',
  measured: 'measured',
}

export const SOURCE_SHORT: Record<NumbersSource, string> = { nominal: 'nom', simulated: 'sim', measured: 'meas' }

export function formatPieces(pieces: number): string {
  return Number.isInteger(pieces) ? String(pieces) : pieces.toFixed(1)
}

export function formatShare(share: number): string {
  return `${Math.round(share * 100)} %`
}
