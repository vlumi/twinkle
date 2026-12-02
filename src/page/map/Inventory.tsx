import type { BufferNumbers } from '../../core/map/numbers.ts'
import type { ColumnKind } from './column.ts'
import { FLOW_Y } from './layout.ts'
import { formatPieces } from '../../core/text/table.ts'
import styles from './LineMap.module.css'

interface InventoryProps {
  center: number
  label: string
  capacity: number | undefined
  columns: { kind: ColumnKind; buffer: BufferNumbers }[]
}

const HALF_WIDTH = 17
const HEIGHT = 28

/** The inventory triangle of a buffer, with the stock in it from each set of numbers. */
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
      {columns.map(({ kind, buffer }, index) => (
        <text
          key={kind}
          className={styles[kind]}
          x={center}
          y={bottom + 17 + index * 15}
          textAnchor="middle"
          aria-label={`${kind}: ${formatPieces(buffer.stock)}`}
        >
          <title>{kind}</title>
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
