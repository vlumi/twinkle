import type { LineModel } from '../model/line.ts'
import { CUSTOMER, LINE } from '../model/places.ts'
import type { Comparison, Measure } from '../validate/compare.ts'
import type { Validation } from '../validate/validate.ts'
import type { RankingMeasure } from './rank.ts'
import { availableChanges, type LeverId, type Scenario } from './scenario.ts'

/**
 * How far the outcome of a scenario can be believed, given what validation found:
 * supported when nothing speaks against it; stretched when it moves far from what was measured, or the
 * model is wrong somewhere else on the line; unsupported when it rests on something the model got wrong;
 * unvalidated when the model was never tried.
 */
export type ConfidenceLevel = 'supported' | 'stretched' | 'unsupported' | 'unvalidated'

export interface Confidence {
  level: ConfidenceLevel
  doubts: Doubt[]
}

/** One reason to believe a scenario's outcome less. */
export type Doubt =
  | { kind: 'not validated' }
  /** The model did not reproduce the measure the scenarios are ranked on. */
  | { kind: 'measure off'; measure: Measure }
  /** The scenario changes a place where the model did not reproduce the floor. */
  | { kind: 'place off'; where: string; measures: Measure[] }
  /** The model did not reproduce the floor at other places, and on a line what is wrong in one place reaches the next. */
  | { kind: 'off elsewhere'; places: string[] }
  /** The scenario moves a parameter this share away from the value the model was validated at. */
  | { kind: 'far from measured'; target: string; lever: LeverId; share: number }

/** A parameter moved by more than a quarter is more than one step from the measured state. */
const ONE_STEP = 0.25

const VALIDATED_AS: Record<RankingMeasure, Measure> = {
  throughput: 'throughput',
  leadTime: 'lead time',
  stock: 'stock',
}

export function confidenceIn(
  scenario: Scenario,
  baseline: LineModel,
  validation: Validation | undefined,
  measure: RankingMeasure,
): Confidence {
  if (!validation) return { level: 'unvalidated', doubts: [{ kind: 'not validated' }] }

  const ranked = validation.overall.find((comparison) => comparison.measure === VALIDATED_AS[measure])
  const measureOff: Doubt[] = ranked && !ranked.holds ? [{ kind: 'measure off', measure: ranked.measure }] : []

  const placesOff = placesChangedBy(scenario, baseline).flatMap((where): Doubt[] => {
    const off = comparisonsAt(validation, where)
      .filter((comparison) => !comparison.holds)
      .map((comparison) => comparison.measure)
    return off.length === 0 ? [] : [{ kind: 'place off', where, measures: off }]
  })

  const current = availableChanges(baseline)
  const far = scenario.changes.flatMap((change): Doubt[] => {
    const now = current.find((each) => each.target === change.target && each.lever === change.lever)
    const share = now ? change.value / now.value - 1 : 0
    return Math.abs(share) > ONE_STEP
      ? [{ kind: 'far from measured', target: change.target, lever: change.lever, share }]
      : []
  })

  const changed = placesChangedBy(scenario, baseline)
  const otherPlacesOff = placesOf(baseline).filter(
    (where) => !changed.includes(where) && comparisonsAt(validation, where).some((comparison) => !comparison.holds),
  )
  const elsewhere: Doubt[] = otherPlacesOff.length > 0 ? [{ kind: 'off elsewhere', places: otherPlacesOff }] : []

  const doubts = [...measureOff, ...placesOff, ...elsewhere, ...far]
  const level =
    measureOff.length + placesOff.length > 0
      ? 'unsupported'
      : elsewhere.length + far.length > 0
        ? 'stretched'
        : 'supported'
  return { level, doubts }
}

/** A change to the line as a whole reaches every process; any other change, the place it names. */
function placesChangedBy(scenario: Scenario, baseline: LineModel): string[] {
  const everywhere = placesOf(baseline)
  const targets = new Set(scenario.changes.map((change) => change.target))
  return targets.has(LINE) ? everywhere : everywhere.filter((place) => targets.has(place))
}

function placesOf(line: LineModel): string[] {
  return [...line.processes.map((process) => process.id), CUSTOMER]
}

function comparisonsAt(validation: Validation, where: string): Comparison[] {
  if (where === CUSTOMER) return validation.finishedGoods
  return validation.processes.find((process) => process.id === where)?.comparisons ?? []
}
