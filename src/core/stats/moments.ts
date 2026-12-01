export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export function average(values: readonly number[]): number {
  return sum(values) / values.length
}

/** The sample standard deviation; zero for fewer than two values. */
export function deviation(values: readonly number[]): number {
  if (values.length < 2) return 0
  const center = average(values)
  return Math.sqrt(sum(values.map((value) => (value - center) ** 2)) / (values.length - 1))
}
