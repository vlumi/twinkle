/** First in, first out, without the cost of shifting an array that has grown long. */
export class Queue<T> {
  private items: T[] = []
  private head = 0

  get length(): number {
    return this.items.length - this.head
  }

  peek(): T | undefined {
    return this.items[this.head]
  }

  /** How many items at the front, one after the other, are of the kind asked for. */
  leading(matches: (item: T) => boolean): number {
    let count = 0
    while (this.head + count < this.items.length && matches(this.items[this.head + count]!)) count++
    return count
  }

  push(item: T): void {
    this.items.push(item)
  }

  shift(): T | undefined {
    if (this.length === 0) return undefined
    const item = this.items[this.head++]
    if (this.head > 1024 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head)
      this.head = 0
    }
    return item
  }
}
