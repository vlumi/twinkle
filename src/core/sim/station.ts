import { machinesOf, type Buffer, type Process } from '../model/line.ts'
import type { Clock, Timer } from './clock.ts'
import { Queue } from './queue.ts'
import type { Random } from './random.ts'

export interface Item {
  id: number
  variant: string
}

/** A process with the buffer in front of it and the machines that work it off, all drawing on that one buffer. */
export class Station {
  readonly process: Process
  readonly inbound = new Queue<Item>()
  readonly cycles: Random
  readonly changeovers: Random
  readonly machines: Machine[]

  constructor(process: Process, random: Random) {
    this.process = process
    this.cycles = random.stream(`${process.id}:cycle`)
    this.changeovers = random.stream(`${process.id}:changeover`)
    this.machines = Array.from({ length: machinesOf(process) }, (_, index) => {
      const failures = random.stream(index === 0 ? `${process.id}:failure` : `${process.id}:failure:${index + 1}`)
      return new Machine(index + 1, failures)
    })
  }

  get hasRoom(): boolean {
    return hasRoom(this.process.inbound, this.inbound.length)
  }

  /** The machines holding a finished piece, the one that has held its piece longest first. */
  get holding(): Machine[] {
    return this.machines
      .filter((machine) => machine.outgoing !== undefined)
      .toSorted((a, b) => a.heldSince - b.heldSince)
  }

  /**
   * The machine to give the first waiting piece to: a free one that is set up for it or, failing that, a
   * free one to change over first. None while every machine is taken, or while as many are changing over
   * to the variant as there are pieces of it waiting in a row: one more changeover would be for nothing.
   */
  machineFor(item: Item): { machine: Machine; changeover: boolean } | undefined {
    const free = this.machines.filter((machine) => machine.isFree)
    const ready = free.find((machine) => !this.needsChangeover(machine, item))
    if (ready) return { machine: ready, changeover: false }
    const changing = this.machines.filter((machine) => machine.changingTo === item.variant).length
    const waiting = this.inbound.leading((each) => each.variant === item.variant)
    return free[0] && changing < waiting ? { machine: free[0], changeover: true } : undefined
  }

  private needsChangeover(machine: Machine, item: Item): boolean {
    return this.process.changeover !== undefined && machine.setup !== undefined && machine.setup !== item.variant
  }
}

/** One machine of a process. A finished piece stays in it until there is room for the piece downstream. */
export class Machine {
  /** Counted from 1 within the process. */
  readonly number: number
  readonly failures: Random
  processing: Item | undefined
  outgoing: Item | undefined
  heldSince = 0
  /** The variant the machine is set up for; none until it has run its first piece. */
  setup: string | undefined
  changingTo: string | undefined
  /** The cycle or the changeover under way. */
  work: Work | undefined
  down = false

  constructor(number: number, failures: Random) {
    this.number = number
    this.failures = failures
  }

  get isFree(): boolean {
    return !this.down && !this.work && !this.outgoing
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
