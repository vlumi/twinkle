export interface Timer {
  readonly at: number
  cancel(): void
}

interface Entry extends Timer {
  order: number
  action: (() => void) | undefined
}

/**
 * The clock of a discrete-event simulation: actions scheduled for a time, run in time order, with
 * actions for the same instant run in the order they were scheduled.
 */
export class Clock {
  private time = 0
  private scheduled = 0
  private readonly heap: Entry[] = []

  get now(): number {
    return this.time
  }

  after(delay: number, action: () => void): Timer {
    if (!(delay >= 0)) throw new Error(`cannot schedule ${delay} seconds from now`)
    return this.at(this.time + delay, action)
  }

  /** For what recurs on a fixed beat: a time worked out from the count of beats does not drift as a sum of delays does. */
  at(time: number, action: () => void): Timer {
    if (!(time >= this.time)) throw new Error(`cannot schedule for ${time}, it is ${this.time}`)
    const entry: Entry = {
      at: time,
      order: this.scheduled++,
      action,
      cancel() {
        entry.action = undefined
      },
    }
    this.push(entry)
    return entry
  }

  /** Runs everything scheduled before `end` and leaves the clock at `end`; actions at `end` itself stay pending. */
  runUntil(end: number): void {
    while (this.heap.length > 0 && this.heap[0]!.at < end) {
      const entry = this.pop()
      this.time = entry.at
      entry.action?.()
    }
    this.time = Math.max(this.time, end)
  }

  private push(entry: Entry): void {
    const heap = this.heap
    let index = heap.length
    heap.push(entry)
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (isBefore(heap[parent]!, entry)) break
      heap[index] = heap[parent]!
      index = parent
    }
    heap[index] = entry
  }

  private pop(): Entry {
    const heap = this.heap
    const first = heap[0]!
    const last = heap.pop()!
    if (heap.length === 0) return first

    let index = 0
    for (;;) {
      let child = 2 * index + 1
      if (child >= heap.length) break
      if (child + 1 < heap.length && isBefore(heap[child + 1]!, heap[child]!)) child++
      if (isBefore(last, heap[child]!)) break
      heap[index] = heap[child]!
      index = child
    }
    heap[index] = last
    return first
  }
}

function isBefore(a: Entry, b: Entry): boolean {
  return a.at < b.at || (a.at === b.at && a.order < b.order)
}
