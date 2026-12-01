import { formatDuration } from '../model/duration.ts'
import type { LineModel } from '../model/line.ts'
import { taktSeconds } from '../model/nominal.ts'
import type { BufferReport, Report } from './report.ts'

/** A report on one screen of plain text. */
export function summarize(report: Report, model: LineModel): string {
  const shifts = report.durationSeconds / model.shiftSeconds
  const nameOf = new Map(model.processes.map((process) => [process.id, process.name]))
  const valueAddedShare = report.leadTimeSeconds === 0 ? 0 : report.valueAddedSeconds / report.leadTimeSeconds

  const facts = [
    ['Throughput', `${report.throughputPerShift.toFixed(1)} per shift`],
    ['Demand', `${model.customer.demandPerShift} per shift, takt ${formatDuration(taktSeconds(model))}`],
    ['Lead time', formatDuration(report.leadTimeSeconds)],
    ['Value-added', `${formatDuration(report.valueAddedSeconds)} (${percent(valueAddedShare, 1)})`],
    ['Service', `${percent(report.service.fillRate, 1)} from stock, ${report.service.backlog} orders waiting`],
    ['Bottleneck', report.bottleneck === null ? 'none stands out' : nameOf.get(report.bottleneck)!],
  ]

  const rows = [
    ['', 'wait', 'stock', 'peak', 'cycle', 'busy', 'change', 'down', 'idle'],
    ...report.processes.map((process) => [
      nameOf.get(process.id)!,
      ...bufferCells(process.inbound),
      formatDuration(process.cycleSeconds),
      percent(process.timeShares.busy),
      percent(process.timeShares.changeover),
      percent(process.timeShares.down),
      percent(process.timeShares.idle),
    ]),
    ['Finished goods', ...bufferCells(report.finishedGoods)],
  ]

  return [
    `${report.line}: ${report.source}, seed ${report.seed}, ${trimmed(shifts)} ${shifts === 1 ? 'shift' : 'shifts'} (${formatDuration(report.durationSeconds)})`,
    '',
    ...table(facts, []),
    '',
    ...table(rows, [1, 2, 3, 4, 5, 6, 7, 8]),
  ].join('\n')
}

function bufferCells(buffer: BufferReport): string[] {
  return [formatDuration(buffer.waitingSeconds), buffer.stock.mean.toFixed(1), String(buffer.stock.max)]
}

function percent(share: number, digits = 0): string {
  return `${(share * 100).toFixed(digits)} %`
}

function trimmed(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, '')
}

function table(rows: string[][], rightAligned: number[]): string[] {
  const columns = Math.max(...rows.map((row) => row.length))
  const widths = Array.from({ length: columns }, (_, column) =>
    Math.max(...rows.map((row) => (row[column] ?? '').length)),
  )
  return rows.map((row) =>
    row
      .map((cell, column) =>
        rightAligned.includes(column) ? cell.padStart(widths[column]!) : cell.padEnd(widths[column]!),
      )
      .join('  ')
      .trimEnd(),
  )
}
