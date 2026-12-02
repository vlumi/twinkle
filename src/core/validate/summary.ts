import type { LineModel } from '../model/line.ts'
import type { RunOrigin } from '../run/run.ts'
import { formatDuration } from '../text/duration.ts'
import { percent, signedPercent, table } from '../text/table.ts'
import { excess, type Comparison, type Measure } from './compare.ts'
import type { Sensitivity } from './sensitivity.ts'
import type { Validation } from './validate.ts'

const FINISHED_GOODS = 'Finished goods'
const LINE = 'Line'
/** A parameter that moves no measure by more than this per percent is not worth a line. */
const WORTH_LISTING = 0.05

/** A validation as text: the verdict, every comparison, what the line hinges on, and what to trust. */
export function summarizeValidation(validation: Validation, sensitivities: Sensitivity[], nominal: LineModel): string {
  const nameOf = new Map(nominal.processes.map((process) => [process.id, process.name]))
  const groups: [string, Comparison[]][] = [
    [LINE, validation.overall],
    ...validation.processes.map((process): [string, Comparison[]] => [nameOf.get(process.id)!, process.comparisons]),
    [FINISHED_GOODS, validation.finishedGoods],
  ]

  return [
    `${validation.against.line}: calibrated on ${runs(validation.calibratedOn)}, tried against ${runs([validation.against])}`,
    `Prediction: ${validation.prediction.replications} simulated shifts of ${formatDuration(validation.prediction.durationSeconds)}, seeds from ${validation.prediction.seed}`,
    '',
    verdict(validation, nameOf),
    '',
    ...comparisonTable(groups),
    '',
    ...sensitivityTable(validation, sensitivities, nameOf),
    '',
    ...trust(groups),
  ].join('\n')
}

function runs(origins: RunOrigin[]): string {
  const seeds = origins.map((origin) => origin.seed).join(', ')
  return `${origins.length === 1 ? 'a' : origins.length} ${origins[0]!.source} ${origins.length === 1 ? 'run' : 'runs'} (seed ${seeds})`
}

function verdict(validation: Validation, nameOf: Map<string, string>): string {
  const score = `Error score ${validation.errorScore.toFixed(2)}, where 1 is the edge of what chance allows.`
  if (validation.holds) return `Holds. ${score}`
  const where = validation.errorLivesAt === null ? '' : ` The error lives at ${nameOf.get(validation.errorLivesAt)}.`
  return `Does not hold. ${score}${where}`
}

function comparisonTable(groups: [string, Comparison[]][]): string[] {
  const rows = groups.flatMap(([name, comparisons]) =>
    comparisons.map((comparison, index) => [
      index === 0 ? name : '',
      comparison.measure,
      amount(comparison.measure, comparison.measured),
      amount(comparison.measure, comparison.predicted),
      `± ${amount(comparison.measure, comparison.spread)}`,
      verdictOf(comparison),
    ]),
  )
  return table([['', '', 'measured', 'predicted', 'spread', ''], ...rows], [2, 3, 4])
}

function verdictOf(comparison: Comparison): string {
  if (!comparison.holds) return `off, ${excess(comparison).toFixed(1)} times the tolerance`
  return comparison.sharp ? 'holds' : 'holds, but chance alone moves it too much to tell'
}

function amount(measure: Measure, value: number): string {
  switch (measure) {
    case 'lead time':
    case 'wait':
    case 'cycle time':
      return formatDuration(value)
    case 'occupied':
      return percent(value, 1)
    case 'throughput':
    case 'stock':
      return value.toFixed(1)
  }
}

function sensitivityTable(validation: Validation, sensitivities: Sensitivity[], nameOf: Map<string, string>): string[] {
  const listed = sensitivities.filter(
    (each) => Math.max(...Object.values(each.elasticity).map(Math.abs)) >= WORTH_LISTING,
  )
  if (listed.length === 0)
    return ['Hinges on no single parameter: none moves a measure by a twentieth of its own change.']

  const samplesOf = (sensitivity: Sensitivity): string => {
    const difference = validation.differences.find(
      (each) => each.where === sensitivity.where && each.parameter === sensitivity.parameter,
    )
    return difference ? `${difference.samples} observations` : ''
  }
  const rows = listed.map((each) => [
    `${nameOf.get(each.where)}, ${each.parameter}`,
    signedPercent(each.elasticity.throughput / 100, 2),
    signedPercent(each.elasticity.leadTime / 100, 2),
    signedPercent(each.elasticity.stock / 100, 2),
    samplesOf(each),
  ])
  return table(
    [['Hinges on, per percent more of', 'throughput', 'lead time', 'stock', 'known from'], ...rows],
    [1, 2, 3, 4],
  )
}

function trust(groups: [string, Comparison[]][]): string[] {
  const describe = (chosen: (comparison: Comparison) => boolean): string =>
    groups
      .map(([name, comparisons]): [string, Comparison[]] => [name, comparisons.filter(chosen)])
      .filter(([, comparisons]) => comparisons.length > 0)
      .map(([name, comparisons]) => `${name} (${comparisons.map((each) => each.measure).join(', ')})`)
      .join('; ')

  const trusted = describe((each) => each.holds && each.sharp)
  const untold = describe((each) => each.holds && !each.sharp)
  const fiction = describe((each) => !each.holds)
  return [
    `Trust it for: ${trusted || 'nothing'}.`,
    ...(untold ? [`Cannot tell for: ${untold}.`] : []),
    `Fiction for: ${fiction || 'nothing this run could show'}.`,
    'Either way only near the runs it was fitted to: the further a what-if moves from them, the less this says.',
  ]
}
