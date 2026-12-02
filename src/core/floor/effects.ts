/** The ways in which the floor differs from the nominal model, each of which can be switched off. */
export interface FloorEffects {
  /** The true parameters are not the nominal ones. */
  noise: boolean
  /** Cycles get slower over a shift. */
  drift: boolean
  /** Two processes share one operator, which the model has no way to say. */
  sharedOperator: boolean
}

export const ALL_EFFECTS: FloorEffects = { noise: true, drift: true, sharedOperator: true }
export const NO_EFFECTS: FloorEffects = { noise: false, drift: false, sharedOperator: false }
