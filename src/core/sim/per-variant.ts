import { Queue } from './queue.ts'

/** Stock and waiting orders, kept per variant: the customer asks for a variant, not for the oldest piece. */
export class PerVariant<T> {
  private readonly queues = new Map<string, Queue<T>>()
  private count = 0

  get length(): number {
    return this.count
  }

  push(variant: string, entry: T): void {
    let queue = this.queues.get(variant)
    if (!queue) this.queues.set(variant, (queue = new Queue()))
    queue.push(entry)
    this.count++
  }

  shift(variant: string): T | undefined {
    const entry = this.queues.get(variant)?.shift()
    if (entry !== undefined) this.count--
    return entry
  }
}
