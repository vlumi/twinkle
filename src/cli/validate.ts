import { parseArgs } from 'node:util'
import { sensitivities } from '../core/validate/sensitivity.ts'
import { summarizeValidation } from '../core/validate/summary.ts'
import { validate } from '../core/validate/validate.ts'
import { inRuns, readLine, readRun, stem, UsageError, writeJson } from './files.ts'
import { main, positiveInteger, seedNumber } from './main.ts'

const usage =
  'npm run validate -- <line.json> <run to calibrate on.jsonl>... <unseen run.jsonl> [--replications 50] [--seed 1]'

main(usage, () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { replications: { type: 'string', default: '50' }, seed: { type: 'string', default: '1' } },
  })
  const [linePath, ...runPaths] = positionals
  if (!linePath || runPaths.length < 2) {
    throw new UsageError('give the nominal line, at least one run to calibrate on, and a run to try the model against')
  }

  const nominal = readLine(linePath)
  const runs = runPaths.map((path) => readRun(path, nominal))
  const unseen = runs.pop()!

  const validation = validate(nominal, runs, unseen, {
    replications: positiveInteger(values.replications, 'replications'),
    seed: seedNumber(values.seed),
  })
  const hinges = sensitivities(validation.model, validation.prediction)

  const file = inRuns(`${stem(runPaths.at(-1)!)}.validation.json`)
  writeJson(file, { ...validation, sensitivities: hinges })

  console.log(summarizeValidation(validation, hinges, nominal))
  console.log(`\n${file}`)
})
