import { sum } from '../stats/moments.ts'
import { mean } from './distribution.ts'
import { machinesOf, type LineModel, type Process } from './line.ts'
import { changeoverRate } from './schedule.ts'

/** What the model says about the line before anything is simulated or measured. */
export interface NominalNumbers {
  taktSeconds: number
  valueAddedSeconds: number
  leadTimeSeconds: number
  processes: ProcessNominal[]
  finishedGoodsWaitingSeconds: number
  /** The process with the least capacity to spare. */
  bottleneck: string
}

export interface ProcessNominal {
  id: string
  cycleSeconds: number
  /** How long the stock in front of the process lasts at the customer's pace. */
  waitingSeconds: number
  availability: number
  /** Cycle time of one machine, with the changeovers spread over the pieces and the downtime over the uptime. */
  effectiveCycleSeconds: number
  capacityPerShift: number
  /** Effective cycle time, shared among the machines, against takt; above one the process cannot meet the demand. */
  utilization: number
}

export function taktSeconds(model: LineModel): number {
  return model.shiftSeconds / model.customer.demandPerShift
}

export function availability(process: Process): number {
  if (!process.failures) return 1
  const up = mean(process.failures.timeBetween)
  return up / (up + mean(process.failures.timeToRepair))
}

/**
 * Waiting time is stock over throughput (Little's law), with the customer's demand standing in for
 * the throughput: the convention of the map, and exact only for a line that keeps up with its customer.
 */
export function nominalNumbers(model: LineModel): NominalNumbers {
  const takt = taktSeconds(model)
  const changeoversPerPiece = changeoverRate(model.variants) / model.schedule.batchSize

  const processes = model.processes.map((process): ProcessNominal => {
    const cycleSeconds = mean(process.cycleTime)
    const changeoverSeconds = process.changeover ? mean(process.changeover) * changeoversPerPiece : 0
    const effectiveCycleSeconds = (cycleSeconds + changeoverSeconds) / availability(process)
    return {
      id: process.id,
      cycleSeconds,
      waitingSeconds: process.inbound.initialStock * takt,
      availability: availability(process),
      effectiveCycleSeconds,
      capacityPerShift: (machinesOf(process) * model.shiftSeconds) / effectiveCycleSeconds,
      utilization: effectiveCycleSeconds / machinesOf(process) / takt,
    }
  })

  const valueAddedSeconds = sum(processes.map((process) => process.cycleSeconds))
  const finishedGoodsWaitingSeconds = model.finishedGoods.initialStock * takt
  const waitingSeconds = sum(processes.map((process) => process.waitingSeconds)) + finishedGoodsWaitingSeconds

  return {
    taktSeconds: takt,
    valueAddedSeconds,
    leadTimeSeconds: waitingSeconds + valueAddedSeconds,
    processes,
    finishedGoodsWaitingSeconds,
    bottleneck: processes.reduce((worst, process) => (process.utilization > worst.utilization ? process : worst)).id,
  }
}
