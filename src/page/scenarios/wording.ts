import type { LineModel } from '../../core/model/line.ts'
import type { Confidence, ConfidenceLevel, Doubt } from '../../core/scenario/confidence.ts'
import type { Outcome, RankingMeasure } from '../../core/scenario/rank.ts'
import { availableChanges, type Change } from '../../core/scenario/scenario.ts'
import { formatDuration } from '../../core/text/duration.ts'
import { formatPieces, signedPercent } from '../../core/text/table.ts'
import { formatValue, targetName } from '../whatif/labels.ts'

export const MEASURE_LABEL: Record<RankingMeasure, string> = {
  throughput: 'Output per shift',
  leadTime: 'Lead time',
  stock: 'Stock',
}

export function formatMeasure(measure: RankingMeasure, value: number): string {
  return measure === 'leadTime' ? formatDuration(value) : formatPieces(value)
}

/** Where the bottleneck of an outcome is, or why there is none: a line that keeps up is held back by demand. */
export function bottleneckName(outcome: Outcome, line: LineModel): string {
  if (outcome.bottleneck !== null) return targetName(line, outcome.bottleneck)
  return outcome.keepsUp ? 'none, the line keeps up with demand' : 'none stands out'
}

export const LEVEL_LABEL: Record<ConfidenceLevel, string> = {
  supported: 'Supported',
  stretched: 'Stretched',
  unsupported: 'Unsupported',
  unvalidated: 'Unvalidated',
}

/** A change in words: "Painting: cycle time to 30 s". */
export function describeChange(change: Change, line: LineModel): string {
  const unit = availableChanges(line).find((each) => each.target === change.target && each.lever === change.lever)!.unit
  const value = unit === 'machines' ? String(change.value) : formatValue(change.value, unit)
  return `${targetName(line, change.target)}: ${change.lever} to ${value}`
}

export function describeDoubts(confidence: Confidence, line: LineModel): string[] {
  return confidence.doubts.map((doubt) => describeDoubt(doubt, line))
}

function describeDoubt(doubt: Doubt, line: LineModel): string {
  switch (doubt.kind) {
    case 'not validated':
      return 'The model was not tried against the floor.'
    case 'measure off':
      return `The model did not reproduce the ${doubt.measure} of the line.`
    case 'place off':
      return `The model is wrong about ${targetName(line, doubt.where)} (${doubt.measures.join(', ')}).`
    case 'off elsewhere':
      return `The model is wrong elsewhere on the line (${doubt.places.map((place) => targetName(line, place)).join(', ')}), and that may reach here.`
    case 'far from measured':
      return `Moves the ${doubt.lever} of ${targetName(line, doubt.target)} ${signedPercent(doubt.share)} from what was measured.`
  }
}
