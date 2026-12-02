import type { MapNumbers, NumbersSource } from '../../core/map/numbers.ts'

/** What a column of numbers on a map is: where it came from, or which side of a change it is. */
export type ColumnKind = NumbersSource | 'before' | 'after'

export interface MapColumn {
  kind: ColumnKind
  numbers: MapNumbers
}

export const KIND_SHORT: Record<ColumnKind, string> = {
  nominal: 'nom',
  simulated: 'sim',
  measured: 'meas',
  before: 'before',
  after: 'after',
}

export function sourceColumn(numbers: MapNumbers): MapColumn {
  return { kind: numbers.source, numbers }
}
