/** The geometry of a map, in SVG user units. Positions only: no number of the line is computed here. */

const MARGIN = 24
const SLOT_WIDTH = 84
const BOX_WIDTH = 212
const STEP = SLOT_WIDTH + BOX_WIDTH
const TOTALS_WIDTH = 244
const GAP = 12

export const ICON = { width: 156, height: 64, top: 16 }
export const CONTROL = { width: 250, height: 56, top: 16 }
export const BOX = { width: BOX_WIDTH, top: 170, headerHeight: 42, rowHeight: 18, labelWidth: 46 }
export const FLOW_Y = BOX.top + 20
export const LADDER = { high: 356, low: 386 }
export const TOTALS = { width: TOTALS_WIDTH, top: 326, rowHeight: 17 }
export const HEIGHT = 424

export interface Layout {
  width: number
  /** Left edge of the buffer slot in front of each process, and of the finished goods slot after the last. */
  slotLeft: (index: number) => number
  slotCenter: (index: number) => number
  boxLeft: (index: number) => number
  boxCenter: (index: number) => number
  slotWidth: number
  supplierCenter: number
  customerCenter: number
  controlCenter: number
  totalsLeft: number
}

export function layoutOf(processCount: number): Layout {
  const flowLeft = MARGIN + (ICON.width - SLOT_WIDTH) / 2
  const slotLeft = (index: number) => flowLeft + index * STEP
  const totalsLeft = slotLeft(processCount) + SLOT_WIDTH + GAP
  const flowRight = slotLeft(processCount) + SLOT_WIDTH
  return {
    width: totalsLeft + TOTALS_WIDTH + MARGIN,
    slotLeft,
    slotCenter: (index) => slotLeft(index) + SLOT_WIDTH / 2,
    boxLeft: (index) => slotLeft(index) + SLOT_WIDTH,
    boxCenter: (index) => slotLeft(index) + SLOT_WIDTH + BOX_WIDTH / 2,
    slotWidth: SLOT_WIDTH,
    supplierCenter: slotLeft(0) + SLOT_WIDTH / 2,
    customerCenter: totalsLeft + TOTALS_WIDTH / 2,
    controlCenter: (flowLeft + flowRight) / 2,
    totalsLeft,
  }
}
