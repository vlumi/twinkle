/** Something handed to the core that it cannot work with: a caller's mistake to report, not a fault to trace. */
export class InputError extends Error {
  override name = 'InputError'
}
