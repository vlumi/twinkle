import { mean } from '../model/distribution.ts'
import type { LineModel } from '../model/line.ts'
import { nominalNumbers } from '../model/nominal.ts'
import type { BufferReport, Report } from '../run/report.ts'

export type NumbersSource = 'nominal' | 'simulated' | 'measured'

/**
 * One set of the numbers a map shows, whichever way they were come by: from the model alone, from a
 * simulation of it, or from a run recorded on the floor. The map draws these and computes none itself.
 */
export interface MapNumbers {
  source: NumbersSource
  throughputPerShift: number
  leadTimeSeconds: number
  valueAddedSeconds: number
  bottleneck: string | null
  processes: ProcessNumbers[]
  finishedGoods: BufferNumbers
}

export interface ProcessNumbers {
  id: string
  inbound: BufferNumbers
  cycleSeconds: number
  /** Zero for a process that does not change over. */
  changeoverSeconds: number
  /** The share of time the process is not broken down. */
  uptime: number
  /** The share of time the process is taken up: working, changing over or broken down. */
  load: number
}

export interface BufferNumbers {
  stock: number
  waitingSeconds: number
}

export function nominalMapNumbers(model: LineModel): MapNumbers {
  const nominal = nominalNumbers(model)
  return {
    source: 'nominal',
    throughputPerShift: Math.min(
      model.customer.demandPerShift,
      ...nominal.processes.map((process) => process.capacityPerShift),
    ),
    leadTimeSeconds: nominal.leadTimeSeconds,
    valueAddedSeconds: nominal.valueAddedSeconds,
    bottleneck: nominal.bottleneck,
    processes: nominal.processes.map((process, index) => {
      const { changeover, inbound } = model.processes[index]!
      return {
        id: process.id,
        inbound: { stock: inbound.initialStock, waitingSeconds: process.waitingSeconds },
        cycleSeconds: process.cycleSeconds,
        changeoverSeconds: changeover ? mean(changeover) : 0,
        uptime: process.availability,
        load: Math.min(1, process.utilization),
      }
    }),
    finishedGoods: {
      stock: model.finishedGoods.initialStock,
      waitingSeconds: nominal.finishedGoodsWaitingSeconds,
    },
  }
}

export function reportMapNumbers(report: Report): MapNumbers {
  return {
    source: report.source === 'floor' ? 'measured' : 'simulated',
    throughputPerShift: report.throughputPerShift,
    leadTimeSeconds: report.leadTimeSeconds,
    valueAddedSeconds: report.valueAddedSeconds,
    bottleneck: report.bottleneck,
    processes: report.processes.map((process) => ({
      id: process.id,
      inbound: bufferNumbers(process.inbound),
      cycleSeconds: process.cycleSeconds,
      changeoverSeconds: process.changeoverSeconds,
      uptime: 1 - process.timeShares.down,
      load: 1 - process.timeShares.idle,
    })),
    finishedGoods: bufferNumbers(report.finishedGoods),
  }
}

function bufferNumbers(buffer: BufferReport): BufferNumbers {
  return { stock: buffer.stock.mean, waitingSeconds: buffer.waitingSeconds }
}
