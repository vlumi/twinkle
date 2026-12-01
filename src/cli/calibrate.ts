import { calibrate } from '../core/calibrate/calibrate.ts'
import { summarizeCalibration } from '../core/calibrate/summary.ts'
import { inRuns, readLine, readRun, stem, UsageError, writeJson } from './files.ts'
import { main } from './main.ts'

main('npm run calibrate -- <line.json> <run.jsonl>...', () => {
  const [linePath, ...runPaths] = process.argv.slice(2)
  if (!linePath || runPaths.length === 0) throw new UsageError('give the nominal line and at least one run of it')

  const nominal = readLine(linePath)
  const runs = runPaths.map((path) => readRun(path, nominal))
  const calibration = calibrate(nominal, runs)

  const file = inRuns(`${stem(runPaths[0]!)}.calibrated.json`)
  writeJson(file, calibration.model)

  console.log(`${nominal.name}: calibrated on ${runs.length} ${runs.length === 1 ? 'run' : 'runs'}\n`)
  console.log(summarizeCalibration(calibration, nominal))
  console.log(`\n${file}`)
})
