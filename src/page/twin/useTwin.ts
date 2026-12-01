import { useMemo, useState } from 'react'
import { ALL_EFFECTS, type FloorEffects } from '../../core/floor/hidden.ts'
import { recordShift } from '../../core/floor/record.ts'
import { nominalMapNumbers, reportMapNumbers, type MapNumbers } from '../../core/map/numbers.ts'
import type { LineModel } from '../../core/model/line.ts'
import { parseLineModel } from '../../core/model/parse.ts'
import { sampleLine } from '../../core/model/sample.ts'
import { fromJsonl } from '../../core/run/jsonl.ts'
import { measure } from '../../core/run/measure.ts'
import type { Report } from '../../core/run/report.ts'
import type { Run } from '../../core/run/run.ts'
import { simulate } from '../../core/sim/simulate.ts'

export interface SimulationSettings {
  seed: number
  shifts: number
}

/** Where the measured numbers come from: a shift recorded on the fake floor here, a run loaded from a file, or nowhere. */
export type FloorSetting =
  | { kind: 'recorded'; seed: number; effects: FloorEffects }
  | { kind: 'loaded'; fileName: string; run: Run }
  | { kind: 'none' }

export interface Twin {
  line: LineModel
  simulation: SimulationSettings
  floor: FloorSetting
  /** What went wrong with the last file, in words for the person who chose it. */
  problem: string | undefined
  simulated: Report
  measured: Report | undefined
  /** The sets of numbers for the map: nominal, simulated and, when there is a floor run, measured. */
  columns: MapNumbers[]
  setSimulation: (settings: SimulationSettings) => void
  setFloor: (setting: FloorSetting) => void
  loadLine: (fileName: string, text: string) => void
  loadRun: (fileName: string, text: string) => void
}

const FIRST_FLOOR: FloorSetting = { kind: 'recorded', seed: 1, effects: ALL_EFFECTS }

/** The state of the page: a line, a simulation of it and a run from the floor, with everything derived from them. */
export function useTwin(): Twin {
  const [line, setLine] = useState(sampleLine)
  const [simulation, setSimulation] = useState<SimulationSettings>({ seed: 1, shifts: 5 })
  const [floor, setFloor] = useState<FloorSetting>(FIRST_FLOOR)
  const [problem, setProblem] = useState<string>()

  const simulated = useMemo(() => {
    const durationSeconds = simulation.shifts * line.shiftSeconds
    return measure(simulate(line, { seed: simulation.seed, durationSeconds }), line)
  }, [line, simulation])

  const measured = useMemo(() => {
    if (floor.kind === 'none') return undefined
    const run = floor.kind === 'loaded' ? floor.run : recordShift(line, { seed: floor.seed, effects: floor.effects })
    return measure(run, line)
  }, [line, floor])

  const columns = useMemo(
    () => [nominalMapNumbers(line), reportMapNumbers(simulated), ...(measured ? [reportMapNumbers(measured)] : [])],
    [line, simulated, measured],
  )

  const loadLine = (fileName: string, text: string) => {
    const result = parseLineModel(parseJson(text))
    if (!result.ok) {
      const issues = result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')
      return setProblem(`${fileName} is not a valid line. ${issues}`)
    }
    setProblem(undefined)
    setLine(result.model)
    setFloor((current) => (current.kind === 'loaded' ? FIRST_FLOOR : current))
  }

  const loadRun = (fileName: string, text: string) => {
    try {
      const run = fromJsonl(text)
      if (run.line !== line.name) throw new Error(`it is a run of "${run.line}", not of "${line.name}"`)
      measure(run, line)
      setProblem(undefined)
      setFloor({ kind: 'loaded', fileName, run })
    } catch (error) {
      setProblem(`${fileName} cannot be used as a run: ${(error as Error).message}.`)
    }
  }

  return { line, simulation, floor, problem, simulated, measured, columns, setSimulation, setFloor, loadLine, loadRun }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
