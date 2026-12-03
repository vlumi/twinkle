import type { ProcessNumbers } from '../../core/map/numbers.ts'
import { machinesOf, type Process } from '../../core/model/line.ts'
import { formatDurationShort } from '../../core/text/duration.ts'
import { percent } from '../../core/text/table.ts'
import { KIND_SHORT, type ColumnKind } from './column.ts'
import { BOX } from './layout.ts'
import styles from './LineMap.module.css'

export interface ProcessColumn {
  kind: ColumnKind
  numbers: ProcessNumbers
  isBottleneck: boolean
}

interface ProcessBoxProps {
  left: number
  process: Process
  columns: ProcessColumn[]
}

const ROWS: { label: string; title: string; of: (numbers: ProcessNumbers, process: Process) => string }[] = [
  { label: 'C/T', title: 'Cycle time', of: (numbers) => formatDurationShort(numbers.cycleSeconds) },
  {
    label: 'C/O',
    title: 'Changeover time',
    of: (numbers, process) => (process.changeover ? formatDurationShort(numbers.changeoverSeconds) : '–'),
  },
  { label: 'Uptime', title: 'Share of time not broken down', of: (numbers) => percent(numbers.uptime) },
  { label: 'Load', title: 'Share of time working, changing over or down', of: (numbers) => percent(numbers.load) },
]

/** A process with machines in parallel is drawn as a stack of boxes, of at most this many. */
const MOST_DRAWN = 3
const STACK_OFFSET = 5

const DATA_BOX_HEIGHT = (ROWS.length + 1) * BOX.rowHeight + 6

/** A process box with its data box: one row per figure, one column per set of numbers. */
export function ProcessBox({ left, process, columns }: ProcessBoxProps) {
  const { top, width, headerHeight, rowHeight, labelWidth } = BOX
  const dataTop = top + headerHeight
  const columnWidth = (width - labelWidth - 6) / columns.length
  const columnRight = (index: number) => left + labelWidth + (index + 1) * columnWidth
  const rowBase = (row: number) => dataTop + (row + 1) * rowHeight - 3
  const bottlenecks = columns.filter((column) => column.isBottleneck)
  const isPrimaryBottleneck = columns.at(-1)!.isBottleneck
  const machines = machinesOf(process)
  const height = headerHeight + DATA_BOX_HEIGHT
  const wasBottleneck = !isPrimaryBottleneck && bottlenecks.every((column) => column.kind === 'before')

  return (
    <g role="group" aria-label={process.name}>
      {Array.from({ length: Math.min(machines, MOST_DRAWN) - 1 }, (_, behind) => behind + 1)
        .toReversed()
        .map((behind) => (
          <rect
            key={behind}
            className={styles.outline}
            x={left + behind * STACK_OFFSET}
            y={top + behind * STACK_OFFSET}
            width={width}
            height={height}
            rx={3}
          />
        ))}
      <rect
        className={`${styles.outline} ${isPrimaryBottleneck ? styles.bottleneck : ''}`}
        x={left}
        y={top}
        width={width}
        height={height}
        rx={3}
      />
      <line className={styles.rule} x1={left} x2={left + width} y1={dataTop} y2={dataTop} />

      <text className={styles.name} x={left + 10} y={top + 18}>
        {process.name}
        {machines > 1 && (
          <tspan className={styles.muted} dx={6}>
            <title>{machines} machines in parallel</title>×{machines}
          </tspan>
        )}
      </text>
      <text className={`${styles.small} ${styles.muted}`} x={left + 10} y={top + 34}>
        {process.operators} {process.operators === 1 ? 'operator' : 'operators'}
        {machines > 1 && ' each'}
      </text>
      {bottlenecks.length > 0 && (
        <g>
          <text
            className={wasBottleneck ? styles.formerBottleneckTag : styles.bottleneckTag}
            x={left + width - 10 - bottlenecks.length * 9}
            y={top + 34}
            textAnchor="end"
          >
            {wasBottleneck ? 'was bottleneck' : 'bottleneck'}
          </text>
          {bottlenecks.map((column, index) => (
            <circle
              key={column.kind}
              className={styles[column.kind]}
              cx={left + width - 12 - (bottlenecks.length - 1 - index) * 9}
              cy={top + 30.5}
              r={3}
            >
              <title>{column.kind}</title>
            </circle>
          ))}
        </g>
      )}

      {columns.map((column, index) => (
        <text
          key={column.kind}
          className={`${styles.small} ${styles[column.kind]}`}
          x={columnRight(index)}
          y={rowBase(0)}
          textAnchor="end"
        >
          {KIND_SHORT[column.kind]}
        </text>
      ))}
      {ROWS.map((row, rowIndex) => (
        <g key={row.label}>
          <text className={styles.muted} x={left + 10} y={rowBase(rowIndex + 1)}>
            <title>{row.title}</title>
            {row.label}
          </text>
          {columns.map((column, index) => (
            <text key={column.kind} x={columnRight(index)} y={rowBase(rowIndex + 1)} textAnchor="end">
              {row.of(column.numbers, process)}
            </text>
          ))}
        </g>
      ))}
    </g>
  )
}
