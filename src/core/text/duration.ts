/** A duration for people: the two largest units that matter, like "3 h 24 min" or "42 s". */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${trimmed(seconds)} s`

  const rounded = Math.round(seconds)
  const hours = Math.floor(rounded / 3600)
  const minutes = Math.floor((rounded % 3600) / 60)
  const rest = rounded % 60
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`
  return rest > 0 ? `${minutes} min ${rest} s` : `${minutes} min`
}

function trimmed(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '')
}

/** A duration in one unit, for where there is no room for two: "45.1 s", "7.5 min", "3.4 h". */
export function formatDurationShort(seconds: number): string {
  if (seconds < 99.95) return `${trimmed(seconds)} s`
  if (seconds < 5970) return `${trimmed(seconds / 60)} min`
  return `${trimmed(seconds / 3600)} h`
}
