import type { Buffer, Process } from '../model/line.ts'
import type { Clock, Timer } from './clock.ts'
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
  readonly cycles: Random
  readonly changeovers: Random
  readonly failures: Random
  processing: Item | undefined
  outgoing: Item | undefined
  /** The variant the process is set up for; none until it has run its first piece. */
  setup: string | undefined
  /** The cycle or the changeover under way. */
  work: Work | undefined
  down = false

  constructor(process: Process, random: Random) {
    this.process = process
    this.cycles = random.stream(`${process.id}:cycle`)
    this.changeovers = random.stream(`${process.id}:changeover`)
    this.failures = random.stream(`${process.id}:failure`)
  }

  get hasRoom(): boolean {
    return hasRoom(this.process.inbound, this.inbound.length)
  }

  get isFree(): boolean {
    return !this.down && !this.work && !this.outgoing
  }

  needsChangeoverFor(item: Item): boolean {
    return this.process.changeover !== undefined && this.setup !== undefined && this.setup !== item.variant
  }
}

export function hasRoom(buffer: Buffer, stock: number): boolean {
  return buffer.capacity === undefined || stock < buffer.capacity
}

/** Timed work that a breakdown can interrupt and a repair lets continue where it stopped. */
export class Work {
  private readonly clock: Clock
  private readonly done: () => void
  private timer: Timer
  private remaining = 0

  constructor(clock: Clock, seconds: number, done: () => void) {
    this.clock = clock
    this.done = done
    this.timer = clock.after(seconds, done)
  }

  pause(): void {
    this.remaining = this.timer.at - this.clock.now
    this.timer.cancel()
  }

  resume(): void {
    this.timer = this.clock.after(this.remaining, this.done)
  }
}
