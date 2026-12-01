import { parseArgs } from 'node:util'
import { recordShift } from '../core/floor/record.ts'
import { formatDuration } from '../core/model/duration.ts'
import { measure } from '../core/run/measure.ts'
import { inRuns, readLine, stem, UsageError, writeRun } from './files.ts'
import { main, positiveInteger, seedNumber } from './main.ts'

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

  for (let shift = 0; shift < shifts; shift++) {
    const seed = firstSeed + shift
    const run = recordShift(model, { seed, effects })
    const file = inRuns(`${stem(path)}-floor-${seed}.jsonl`)
    writeRun(file, run)

    const report = measure(run, model)
    console.log(
      `${file}  ${run.events.length} events, ${report.throughputPerShift} pieces, lead time ${formatDuration(report.leadTimeSeconds)}`,
    )
  }
})
