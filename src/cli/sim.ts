import { parseArgs } from 'node:util'
import { measure } from '../core/run/measure.ts'
import { summarize } from '../core/run/summary.ts'
import { simulate } from '../core/sim/simulate.ts'
import { inRuns, readLine, stem, UsageError, writeJson, writeRun } from './files.ts'
import { main, positiveNumber, seedNumber } from './main.ts'

main('npm run sim -- <line.json> [--shifts 1] [--seed 1]', () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { shifts: { type: 'string', default: '1' }, seed: { type: 'string', default: '1' } },
  })
  const [path] = positionals
  if (!path || positionals.length > 1) throw new UsageError('give one line to simulate')

  const model = readLine(path)
  const seed = seedNumber(values.seed)
  const durationSeconds = positiveNumber(values.shifts, 'shifts') * model.shiftSeconds

  const run = simulate(model, { seed, durationSeconds })
  const report = measure(run, model)

  const name = inRuns(`${stem(path)}-sim-${seed}`)
  writeRun(`${name}.jsonl`, run)
  writeJson(`${name}.report.json`, report)

  console.log(summarize(report, model))
  console.log(`\n${name}.jsonl, ${name}.report.json`)
})
