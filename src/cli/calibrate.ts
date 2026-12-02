import { calibrate } from '../core/calibrate/calibrate.ts'
import { summarizeCalibration } from '../core/calibrate/summary.ts'
import { parseLineModel } from '../core/model/parse.ts'
import { inRuns, readLine, readRun, stem, writeJson } from './files.ts'
import { main, UsageError } from './main.ts'

main('npm run calibrate -- <line.json> <run.jsonl>...', () => {
  const [linePath, ...runPaths] = process.argv.slice(2)
  if (!linePath || runPaths.length === 0) throw new UsageError('give the nominal line and at least one run of it')

  const nominal = readLine(linePath)
  const runs = runPaths.map((path) => readRun(path, nominal))
  const calibration = calibrate(nominal, runs)

  const check = parseLineModel(JSON.parse(JSON.stringify(calibration.model)))
  if (!check.ok) {
    const issues = check.issues.map((issue) => `  ${issue.path}: ${issue.message}`)
    throw new UsageError(['these runs do not calibrate to a valid line:', ...issues].join('\n'))
  }

  const file = inRuns(`${stem(runPaths[0]!)}.calibrated.json`)
  writeJson(file, calibration.model)

  console.log(`${nominal.name}: calibrated on ${runs.length} ${runs.length === 1 ? 'run' : 'runs'}\n`)
  console.log(summarizeCalibration(calibration, nominal))
  console.log(`\n${file}`)
})
