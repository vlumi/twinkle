import type { Buffer, Process } from '../model/line.ts'
import { Queue } from './queue.ts'
import type { Random } from './random.ts'

export interface Item {
  id: number
  variant: string
}

/** A process with the buffer in front of it. A finished piece stays in the process until there is room for it downstream. */
export class Station {
  readonly process: Process
  readonly inbound = new Queue<Item>()
  readonly random: Random
  processing: Item | undefined
  outgoing: Item | undefined

  constructor(process: Process, random: Random) {
    this.process = process
    this.random = random
  }

  get hasRoom(): boolean {
    return hasRoom(this.process.inbound, this.inbound.length)
  }

  get isFree(): boolean {
    return !this.processing && !this.outgoing
  }
}

export function hasRoom(buffer: Buffer, stock: number): boolean {
  return buffer.capacity === undefined || stock < buffer.capacity
}
