import styles from './LineMap.module.css'

type Point = readonly [x: number, y: number]

interface ArrowProps {
  /** The corners of the arrow, from its tail to its tip; the last stretch is horizontal or vertical. */
  points: Point[]
  kind: 'material' | 'information'
}

const HEAD = { material: 9, information: 7 }

export function Arrow({ points, kind }: ArrowProps) {
  const tip = points.at(-1)!
  const before = points.at(-2)!
  const size = HEAD[kind]
  const angle = (Math.atan2(tip[1] - before[1], tip[0] - before[0]) * 180) / Math.PI
  const shaft = points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')

  return (
    <g>
      <path className={styles[kind]} d={shaft} />
      <path
        className={styles[`${kind}Head`]}
        d={`M0 0 L${-size} ${-size / 2} L${-size} ${size / 2} Z`}
        transform={`translate(${tip[0]} ${tip[1]}) rotate(${angle})`}
      />
    </g>
  )
}
