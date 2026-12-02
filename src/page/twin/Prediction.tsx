import type { ReplicationOptions } from '../../core/sim/replicate.ts'
import { formatDuration } from '../../core/text/duration.ts'

interface PredictionProps {
  /** The fingerprint of the model simulated. */
  model: string
  calibrated: boolean
  prediction: ReplicationOptions
}

/** What the numbers next to it are means of, so that they can be made again and told from the others on the page. */
export function Prediction({ model, calibrated, prediction }: PredictionProps) {
  return (
    <p className="sources">
      <span>
        Means over {prediction.replications} simulated runs of {formatDuration(prediction.durationSeconds)} each, seeds
        from {prediction.seed}, on the {calibrated ? 'calibrated' : 'nominal'} model.{' '}
        <code>model {model.slice(0, 7)}</code>
      </span>
    </p>
  )
}
