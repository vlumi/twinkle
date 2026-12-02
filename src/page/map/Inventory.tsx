import type { BufferNumbers, NumbersSource } from '../../core/map/numbers.ts'
import { FLOW_Y } from './layout.ts'
import { formatPieces } from '../../core/text/table.ts'
import styles from './LineMap.module.css'

interface InventoryProps {
  center: number
  label: string
  capacity: number | undefined
  columns: { source: NumbersSource; buffer: BufferNumbers }[]
}

const HALF_WIDTH = 17
const HEIGHT = 28

/** The inventory triangle of a buffer, with the stock in it from each source of numbers. */
export function Inventory({ center, label, capacity, columns }: InventoryProps) {
  const top = FLOW_Y - HEIGHT / 2
  const bottom = FLOW_Y + HEIGHT / 2
  return (
    <g role="group" aria-label={label}>
      <path
        className={styles.triangle}
        d={`M${center} ${top} L${center + HALF_WIDTH} ${bottom} L${center - HALF_WIDTH} ${bottom} Z`}
      />
      <text className={`${styles.small} ${styles.muted}`} x={center} y={bottom - 5} textAnchor="middle">
        I
      </text>
      {columns.map(({ source, buffer }, index) => (
        <text
          key={source}
          className={styles[source]}
          x={center}
          y={bottom + 17 + index * 15}
          textAnchor="middle"
          aria-label={`${source}: ${formatPieces(buffer.stock)}`}
        >
          <title>{source}</title>
          {formatPieces(buffer.stock)}
        </text>
      ))}
      {capacity !== undefined && (
        <text
          className={`${styles.small} ${styles.muted}`}
          x={center}
          y={bottom + 19 + columns.length * 15}
          textAnchor="middle"
        >
          max {capacity}
        </text>
      )}
    </g>
  )
}
