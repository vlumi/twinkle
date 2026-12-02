import { useMemo, useState } from 'react'
import { ALL_EFFECTS, type FloorEffects } from '../../core/floor/effects.ts'
import { recordShift } from '../../core/floor/record.ts'
import { nominalMapNumbers, reportMapNumbers, type MapNumbers } from '../../core/map/numbers.ts'
import { fingerprint } from '../../core/model/fingerprint.ts'
import type { LineModel } from '../../core/model/line.ts'
import { parseLineModel } from '../../core/model/parse.ts'
import { sampleLine } from '../../core/model/sample.ts'
import { fromJsonl } from '../../core/run/jsonl.ts'
import { measure } from '../../core/run/measure.ts'
import type { Report } from '../../core/run/report.ts'
import type { Run } from '../../core/run/run.ts'
import { rank, tryScenarios, type Ranking, type RankingMeasure, type Trials } from '../../core/scenario/rank.ts'
import { appliesTo, applyChanges, type Change, type Scenario } from '../../core/scenario/scenario.ts'
import type { ReplicationOptions } from '../../core/sim/replicate.ts'
import { simulate } from '../../core/sim/simulate.ts'
import { validate, type Validation } from '../../core/validate/validate.ts'
import { readScenarios, writeScenarios } from '../scenarios/storage.ts'

export interface SimulationSettings {
  seed: number
  shifts: number
}

/** Where the measured numbers come from: a shift recorded on the fake floor here, a run loaded from a file, or nowhere. */
export type FloorSetting =
  | { kind: 'recorded'; seed: number; effects: FloorEffects }
  | { kind: 'loaded'; fileName: string; run: Run }
  | { kind: 'none' }

/** A line with its simulation: the baseline, or the baseline with changes made. */
export interface Simulated {
  line: LineModel
  simulated: Report
}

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
  /** The line calibrated on further recorded shifts and tried against the measured one; undefined without a recorded shift. */
  validation: Validation | undefined
  /** What changes are tried on: the calibrated model when there is one, the nominal line otherwise. */
  baseline: Simulated
  /** The changes being tried on the baseline. */
  changes: Change[]
  /** The baseline with the changes made, and the two tried against each other; undefined when nothing is changed. */
  whatIf: (Simulated & { trials: Trials }) | undefined
  /** The saved scenarios that fit this line. */
  scenarios: Scenario[]
  /** The saved scenarios that do not: kept, and shown as such, so that none is lost or overwritten unseen. */
  unfitScenarios: Scenario[]
  rankingMeasure: RankingMeasure
  /** The saved scenarios tried on the baseline, best first; undefined when none is saved. */
  ranking: Ranking | undefined
  setSimulation: (settings: SimulationSettings) => void
  /** Changes where the measured numbers come from. The changes being tried are dropped: the baseline they were made on is gone. */
  setFloor: (setting: FloorSetting) => void
  /** Records a shift again with the seed and effects last recorded with. */
  recordShift: () => void
  setChanges: (changes: Change[]) => void
  setRankingMeasure: (measure: RankingMeasure) => void
  /** Saves the changes being tried under a name, replacing a scenario of the same name. */
  saveScenario: (name: string) => void
  deleteScenario: (name: string) => void
  loadLine: (fileName: string, text: string) => void
  loadRun: (fileName: string, text: string) => void
}

type Recorded = Extract<FloorSetting, { kind: 'recorded' }>

const FIRST_FLOOR: Recorded = { kind: 'recorded', seed: 1, effects: ALL_EFFECTS }
/** The shifts after the measured one that the model is calibrated on. */
const CALIBRATION_SHIFTS = 5
const VALIDATION_REPLICATIONS = 20
const RANKING_REPLICATIONS = 10

/** The state of the page: a line, a simulation of it, runs from the floor and scenarios, with everything derived from them. */
export function useTwin(): Twin {
  const [line, setLine] = useState(sampleLine)
  const [simulation, setSimulation] = useState<SimulationSettings>({ seed: 1, shifts: 5 })
  const [floor, setFloorSetting] = useState<FloorSetting>(FIRST_FLOOR)
  const [lastRecorded, setLastRecorded] = useState<Recorded>(FIRST_FLOOR)
  const [problem, setProblem] = useState<string>()
  const [changes, setChanges] = useState<Change[]>([])
  const [saved, setSaved] = useState<Scenario[]>(() => readScenarios(line.name))
  const [rankingMeasure, setRankingMeasure] = useState<RankingMeasure>('throughput')

  const simulated = useMemo(() => simulateLine(line, simulation), [line, simulation])

  const floorRuns = useMemo(() => {
    if (floor.kind === 'none') return undefined
    if (floor.kind === 'loaded') return { measured: floor.run, calibration: [] }
    const shift = (offset: number) => recordShift(line, { seed: floor.seed + offset, effects: floor.effects })
    return {
      measured: shift(0),
      calibration: Array.from({ length: CALIBRATION_SHIFTS }, (_, index) => shift(index + 1)),
    }
  }, [line, floor])

  const measured = useMemo(() => floorRuns && measure(floorRuns.measured, line), [line, floorRuns])

  const validation = useMemo(() => {
    if (!floorRuns || floorRuns.calibration.length === 0) return undefined
    return validate(line, floorRuns.calibration, floorRuns.measured, { replications: VALIDATION_REPLICATIONS })
  }, [line, floorRuns])

  const columns = useMemo(
    () => [nominalMapNumbers(line), reportMapNumbers(simulated), ...(measured ? [reportMapNumbers(measured)] : [])],
    [line, simulated, measured],
  )

  const baseline = useMemo(() => {
    const model = validation?.model ?? line
    return { line: model, simulated: simulateLine(model, simulation) }
  }, [line, validation, simulation])

  const whatIf = useMemo(() => {
    if (changes.length === 0) return undefined
    const changed = applyChanges(baseline.line, changes)
    return {
      line: changed,
      simulated: simulateLine(changed, simulation),
      trials: tryScenarios(baseline.line, [{ name: 'What if', changes }], replicationsOf(simulation, line)),
    }
  }, [baseline, simulation, changes, line])

  const scenarios = useMemo(
    () => saved.filter((scenario) => appliesTo(baseline.line, scenario.changes)),
    [saved, baseline],
  )
  const unfitScenarios = useMemo(() => saved.filter((scenario) => !scenarios.includes(scenario)), [saved, scenarios])

  const trials = useMemo(() => {
    if (scenarios.length === 0) return undefined
    return tryScenarios(baseline.line, scenarios, replicationsOf(simulation, line))
  }, [baseline, scenarios, simulation, line])

  const ranking = useMemo(() => trials && rank(trials, rankingMeasure), [trials, rankingMeasure])

  const setFloor = (setting: FloorSetting) => {
    setFloorSetting(setting)
    if (setting.kind === 'recorded') setLastRecorded(setting)
    setChanges([])
    setProblem(undefined)
  }

  const keep = (next: Scenario[]) => {
    setSaved(next)
    writeScenarios(line.name, next)
  }

  const loadLine = (fileName: string, text: string) => {
    const result = parseLineModel(parseJson(text))
    if (!result.ok) {
      const issues = result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')
      return setProblem(`${fileName} is not a valid line. ${issues}`)
    }
    setProblem(undefined)
    setLine(result.model)
    setChanges([])
    setSaved(readScenarios(result.model.name))
    if (floor.kind === 'loaded') setFloorSetting(lastRecorded)
  }

  const loadRun = (fileName: string, text: string) => {
    try {
      const run = fromJsonl(text)
      if (run.source !== 'floor') throw new Error('it is a simulated run, and a measurement has to come from the floor')
      if (run.line !== line.name) throw new Error(`it is a run of "${run.line}", not of "${line.name}"`)
      if (run.model !== fingerprint(line)) throw new Error(`it is a run of another version of "${line.name}"`)
      measure(run, line)
      setFloor({ kind: 'loaded', fileName, run })
    } catch (error) {
      setProblem(`${fileName} cannot be used as a run: ${(error as Error).message}.`)
    }
  }

  return {
    line,
    simulation,
    floor,
    problem,
    simulated,
    measured,
    columns,
    validation,
    baseline,
    changes,
    whatIf,
    scenarios,
    unfitScenarios,
    rankingMeasure,
    ranking,
    setSimulation,
    setFloor,
    recordShift: () => setFloor(lastRecorded),
    setChanges,
    setRankingMeasure,
    saveScenario: (name) => keep([...saved.filter((scenario) => scenario.name !== name), { name, changes }]),
    deleteScenario: (name) => keep(saved.filter((scenario) => scenario.name !== name)),
    loadLine,
    loadRun,
  }
}

function replicationsOf(settings: SimulationSettings, line: LineModel): ReplicationOptions {
  return {
    seed: settings.seed,
    replications: RANKING_REPLICATIONS,
    durationSeconds: settings.shifts * line.shiftSeconds,
  }
}

/** The same seed for a line and for its what-if, so that the two differ by the changes and not by the draw. */
function simulateLine(line: LineModel, settings: SimulationSettings): Report {
  const durationSeconds = settings.shifts * line.shiftSeconds
  return measure(simulate(line, { seed: settings.seed, durationSeconds }), line)
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
