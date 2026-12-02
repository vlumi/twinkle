import type { MapNumbers } from '../../core/map/numbers.ts'
import { mean } from '../../core/model/distribution.ts'
import type { LineModel } from '../../core/model/line.ts'
import { taktSeconds } from '../../core/model/nominal.ts'
import { formatDuration, formatDurationShort } from '../../core/text/duration.ts'
import { Arrow } from './arrows.tsx'
import { Inventory } from './Inventory.tsx'
import { Ladder } from './Ladder.tsx'
import { BOX, CONTROL, FLOW_Y, HEIGHT, ICON, layoutOf } from './layout.ts'
import styles from './LineMap.module.css'
import { Outside } from './Outside.tsx'
import { ProcessBox } from './ProcessBox.tsx'

interface LineMapProps {
  model: LineModel
  /** One or more sets of numbers to show side by side; the timeline follows the last. */
  columns: MapNumbers[]
  /** What tells this map from another on the same page. */
  title?: string
}

/** Below this share of its drawn size the map scrolls sideways instead of shrinking further: its text would be too small to read. */
const SMALLEST_SCALE = 0.7

/** The material and information flow of a line, drawn in the notation of a value stream map. */
export function LineMap({ model, columns, title }: LineMapProps) {
  const layout = layoutOf(model.processes.length)
  const count = model.processes.length
  const iconBottom = ICON.top + ICON.height
  const iconMiddle = ICON.top + ICON.height / 2 + 6
  const controlLeft = layout.controlCenter - CONTROL.width / 2
  const controlBottom = CONTROL.top + CONTROL.height
  const pacemaker = model.processes.findIndex((process) => process.id === model.schedule.pacemaker)
  const scheduleY = (controlBottom + BOX.top) / 2

  return (
    <div className={styles.scroll}>
      <svg
        className={styles.map}
        style={{ minWidth: `${layout.width * SMALLEST_SCALE}px` }}
        viewBox={`0 0 ${layout.width} ${HEIGHT}`}
        role="group"
        aria-label={`${title ? `${title}: value` : 'Value'} stream map of ${model.name}`}
      >
        <Outside
          center={layout.supplierCenter}
          name={model.supplier.name}
          detail={`${model.supplier.deliveryQuantity} every ${formatDuration(mean(model.supplier.deliveryInterval))}`}
        />
        <Outside
          center={layout.customerCenter}
          name={model.customer.name}
          detail={`${model.customer.demandPerShift} per shift`}
        />

        <g role="group" aria-label="Production control">
          <rect
            className={styles.outline}
            x={controlLeft}
            y={CONTROL.top}
            width={CONTROL.width}
            height={CONTROL.height}
            rx={3}
          />
          <text className={styles.name} x={layout.controlCenter} y={CONTROL.top + 23} textAnchor="middle">
            Production control
          </text>
          <text
            className={`${styles.small} ${styles.muted}`}
            x={layout.controlCenter}
            y={CONTROL.top + 42}
            textAnchor="middle"
          >
            takt {formatDurationShort(taktSeconds(model))} · batches of {model.schedule.batchSize}
          </text>
        </g>

        <Arrow
          kind="information"
          points={[
            [layout.customerCenter - ICON.width / 2, iconMiddle],
            [controlLeft + CONTROL.width, iconMiddle],
          ]}
        />
        <Arrow
          kind="information"
          points={[
            [controlLeft, iconMiddle],
            [layout.supplierCenter + ICON.width / 2, iconMiddle],
          ]}
        />
        <Arrow
          kind="information"
          points={[
            [layout.controlCenter, controlBottom],
            [layout.controlCenter, scheduleY],
            [layout.boxCenter(pacemaker), scheduleY],
            [layout.boxCenter(pacemaker), BOX.top],
          ]}
        />
        <text className={`${styles.small} ${styles.muted}`} x={layout.boxCenter(pacemaker) + 8} y={BOX.top - 10}>
          schedule
        </text>

        <Arrow
          kind="material"
          points={[
            [layout.supplierCenter, iconBottom],
            [layout.supplierCenter, FLOW_Y - 22],
          ]}
        />
        {model.processes.map((process, index) => (
          <Arrow
            key={process.id}
            kind="material"
            points={[
              [index === 0 ? layout.slotCenter(0) + 22 : layout.boxLeft(index - 1) + BOX.width, FLOW_Y],
              [layout.boxLeft(index), FLOW_Y],
            ]}
          />
        ))}
        <Arrow
          kind="material"
          points={[
            [layout.boxLeft(count - 1) + BOX.width, FLOW_Y],
            [layout.customerCenter, FLOW_Y],
            [layout.customerCenter, iconBottom],
          ]}
        />

        {model.processes.map((process, index) => (
          <g key={process.id}>
            <Inventory
              center={layout.slotCenter(index)}
              label={`Stock in front of ${process.name}`}
              capacity={process.inbound.capacity}
              columns={columns.map((numbers) => ({
                source: numbers.source,
                buffer: numbers.processes[index]!.inbound,
              }))}
            />
            <ProcessBox
              left={layout.boxLeft(index)}
              process={process}
              columns={columns.map((numbers) => ({
                source: numbers.source,
                numbers: numbers.processes[index]!,
                isBottleneck: numbers.bottleneck === process.id,
              }))}
            />
          </g>
        ))}
        <Inventory
          center={layout.slotCenter(count)}
          label="Finished goods"
          capacity={model.finishedGoods.capacity}
          columns={columns.map((numbers) => ({ source: numbers.source, buffer: numbers.finishedGoods }))}
        />

        <Ladder layout={layout} columns={columns} />
      </svg>
    </div>
  )
}
