/**
 * The places of a line that are not processes, as they are addressed wherever a process id is: in the
 * stock count of a run, in a calibration, in a change. No process may take either as its id.
 */

/** In front of the customer: the finished goods. */
export const CUSTOMER = 'customer'

/** The line as a whole, for what belongs to no one place: the schedule, the demand, the deliveries. */
export const LINE = 'line'

export const RESERVED_IDS: readonly string[] = [CUSTOMER, LINE]
