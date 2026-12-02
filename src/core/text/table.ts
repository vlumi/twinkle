/** Rows as lines of text, the columns padded to line up; the columns named are right-aligned. */
export function table(rows: string[][], rightAligned: number[] = []): string[] {
  const columns = Math.max(...rows.map((row) => row.length))
  const widths = Array.from({ length: columns }, (_, column) =>
    Math.max(...rows.map((row) => (row[column] ?? '').length)),
  )
  return rows.map((row) =>
    row
      .map((cell, column) =>
        rightAligned.includes(column) ? cell.padStart(widths[column]!) : cell.padEnd(widths[column]!),
      )
      .join('  ')
      .trimEnd(),
  )
}

export function percent(share: number, digits = 0): string {
  return `${(share * 100).toFixed(digits)} %`
}

export function signedPercent(share: number, digits = 0): string {
  return `${share > 0 ? '+' : ''}${percent(share, digits)}`
}

/** A number of pieces: whole when it is whole, to one decimal when it is a mean. */
export function formatPieces(pieces: number): string {
  return Number.isInteger(pieces) ? String(pieces) : pieces.toFixed(1)
}
