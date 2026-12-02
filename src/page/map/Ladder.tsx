import type { MapNumbers } from '../../core/map/numbers.ts'
import { formatDurationShort } from '../../core/text/duration.ts'
import { formatPieces } from '../../core/text/table.ts'
import type { MapColumn } from './column.ts'
import { BOX, LADDER, TOTALS, type Layout } from './layout.ts'
import styles from './LineMap.module.css'

interface LadderProps {
  layout: Layout
  columns: MapColumn[]
}

/**
 * The timeline under the map: the wait in each buffer on the upper level and the cycle of each process on
 * the lower one, for the last set of numbers given; the totals of every set next to it.
 */
export function Ladder({ layout, columns }: LadderProps) {
  const { kind, numbers: shown } = columns.at(-1)!
  const { high, low } = LADDER
  const count = shown.processes.length

  const steps = shown.processes.flatMap((_, index) => [
    `H${layout.boxLeft(index)} V${low}`,
    `H${layout.boxLeft(index) + BOX.width} V${high}`,
  ])
  const path = `M${layout.slotLeft(0)} ${high} ${steps.join(' ')} H${layout.slotLeft(count) + layout.slotWidth}`

  return (
    <g role="group" aria-label={`Timeline, ${kind}`}>
      <path className={styles.ladder} d={path} />
      {shown.processes.map((process, index) => (
        <g key={process.id}>
          <text className={styles[kind]} x={layout.slotCenter(index)} y={high - 7} textAnchor="middle">
            {formatDurationShort(process.inbound.waitingSeconds)}
          </text>
          <text className={styles[kind]} x={layout.boxCenter(index)} y={low + 16} textAnchor="middle">
            {formatDurationShort(process.cycleSeconds)}
          </text>
        </g>
      ))}
      <text className={styles[kind]} x={layout.slotCenter(count)} y={high - 7} textAnchor="middle">
        {formatDurationShort(shown.finishedGoods.waitingSeconds)}
      </text>
      <Totals left={layout.totalsLeft} columns={columns} />
    </g>
  )
}

const TOTAL_COLUMNS: { label: string; title: string; of: (numbers: MapNumbers) => string }[] = [
  { label: 'L/T', title: 'Lead time', of: (numbers) => formatDurationShort(numbers.leadTimeSeconds) },
  { label: 'VA', title: 'Value-added time', of: (numbers) => formatDurationShort(numbers.valueAddedSeconds) },
  { label: 'Out', title: 'Pieces per shift', of: (numbers) => formatPieces(numbers.throughputPerShift) },
]

function Totals({ left, columns }: { left: number; columns: MapColumn[] }) {
  const { top, width, rowHeight } = TOTALS
  const sourceWidth = 76
  const columnWidth = (width - sourceWidth - 8) / TOTAL_COLUMNS.length
  const columnRight = (index: number) => left + sourceWidth + (index + 1) * columnWidth
  const rowBase = (row: number) => top + (row + 1) * rowHeight - 1

  return (
    <g role="group" aria-label="Totals">
      <rect
        className={styles.outline}
        x={left}
        y={top}
        width={width}
        height={(columns.length + 1) * rowHeight + 8}
        rx={3}
      />
      {TOTAL_COLUMNS.map((column, index) => (
        <text key={column.label} className={styles.muted} x={columnRight(index)} y={rowBase(0)} textAnchor="end">
          <title>{column.title}</title>
          {column.label}
        </text>
      ))}
      {columns.map(({ kind, numbers }, row) => (
        <g key={kind}>
          <text className={styles[kind]} x={left + 10} y={rowBase(row + 1)}>
            {kind}
          </text>
          {TOTAL_COLUMNS.map((column, index) => (
            <text key={column.label} x={columnRight(index)} y={rowBase(row + 1)} textAnchor="end">
              {column.of(numbers)}
            </text>
          ))}
        </g>
      ))}
    </g>
  )
}
