import { parseArgs } from 'node:util'
import { recordShift } from '../core/floor/record.ts'
import { measure } from '../core/run/measure.ts'
import { formatDuration } from '../core/text/duration.ts'
import { formatPieces } from '../core/text/table.ts'
import { inRuns, readLine, stem, writeRun } from './files.ts'
import { main, positiveInteger, seedNumber, UsageError } from './main.ts'

const usage = 'npm run floor -- <line.json> [--shifts 1] [--seed 1] [--no-noise] [--no-drift] [--no-shared-operator]'

main(usage, () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    allowNegative: true,
    options: {
      shifts: { type: 'string', default: '1' },
      seed: { type: 'string', default: '1' },
      noise: { type: 'boolean', default: true },
      drift: { type: 'boolean', default: true },
      'shared-operator': { type: 'boolean', default: true },
    },
  })
  const [path] = positionals
  if (!path || positionals.length > 1) throw new UsageError('give one line to run on the floor')

  const model = readLine(path)
  const firstSeed = seedNumber(values.seed)
  const shifts = positiveInteger(values.shifts, 'shifts')
  const effects = { noise: values.noise, drift: values.drift, sharedOperator: values['shared-operator'] }

  const switchedOff = [
    !effects.noise && 'noise',
    !effects.drift && 'drift',
    !effects.sharedOperator && 'shared-operator',
  ]
  const without = switchedOff
    .filter(Boolean)
    .map((effect) => `-no-${effect}`)
    .join('')

  for (let shift = 0; shift < shifts; shift++) {
    const seed = firstSeed + shift
    const run = recordShift(model, { seed, effects })
    const file = inRuns(`${stem(path)}-floor${without}-${seed}.jsonl`)
    writeRun(file, run)

    const report = measure(run, model)
    console.log(
      `${file}  ${run.events.length} events, ${formatPieces(report.throughputPerShift)} pieces, lead time ${formatDuration(report.leadTimeSeconds)}`,
    )
  }
})
