import { ICON } from './layout.ts'
import styles from './LineMap.module.css'

interface OutsideProps {
  center: number
  name: string
  detail: string
}

/** A supplier or a customer: the factory outline that stands for anything outside the line. */
export function Outside({ center, name, detail }: OutsideProps) {
  const left = center - ICON.width / 2
  const { top, width, height } = ICON
  const roof = 14
  const tooth = width / 3
  const outline = [
    `M${left} ${top + height}`,
    `V${top + roof}`,
    `L${left + tooth} ${top} V${top + roof}`,
    `L${left + 2 * tooth} ${top} V${top + roof}`,
    `L${left + width} ${top}`,
    `V${top + height} Z`,
  ].join(' ')

  return (
    <g>
      <path className={styles.outline} d={outline} />
      <text className={styles.name} x={center} y={top + roof + 20} textAnchor="middle">
        {name}
      </text>
      <text className={`${styles.small} ${styles.muted}`} x={center} y={top + roof + 38} textAnchor="middle">
        {detail}
      </text>
    </g>
  )
}
