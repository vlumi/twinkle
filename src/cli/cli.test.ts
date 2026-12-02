import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

const here = resolve(import.meta.dirname)
const sample = resolve(here, '../../lines/sample.json')

interface Result {
  status: number | null
  stdout: string
  stderr: string
}

let work: string

/** Runs a command the way `npm run` does, in a directory of its own so that what it writes under runs/ stays there. */
function run(command: string, ...args: string[]): Result {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(here, `${command}.ts`), ...args], {
    cwd: work,
    encoding: 'utf8',
  })
  return { status, stdout, stderr: stderr.replace(/^.*ExperimentalWarning.*\n(.*--trace-warnings.*\n)?/gm, '') }
}

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'twinkle-cli-'))
})

describe('sim', () => {
  it('simulates a line, prints the summary and writes the run and its report', () => {
    const result = run('sim', sample, '--shifts', '2', '--seed', '3')

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Bracket line: simulation, seed 3, 2 shifts (15 h)')
    expect(result.stdout).toContain('runs/sample-sim-3.jsonl, runs/sample-sim-3.report.json')
    const report = JSON.parse(readFileSync(join(work, 'runs/sample-sim-3.report.json'), 'utf8'))
    expect(report).toMatchObject({ line: 'Bracket line', source: 'simulation', seed: 3, durationSeconds: 54_000 })
  })

  it('writes the same run for the same seed', () => {
    run('sim', sample, '--seed', '4')
    const first = readFileSync(join(work, 'runs/sample-sim-4.jsonl'), 'utf8')
    run('sim', sample, '--seed', '4')
    expect(readFileSync(join(work, 'runs/sample-sim-4.jsonl'), 'utf8')).toBe(first)
  })

  it.each([
    ['no line', [], 'give one line to simulate'],
    ['a file that is not there', ['nowhere.json'], 'cannot read nowhere.json'],
    ['an option it does not have', [sample, '--bogus'], "Unknown option '--bogus'"],
    ['an option without its value', [sample, '--seed'], "'--seed <value>' argument missing"],
    [
      'a seed beyond the range of seeds',
      [sample, '--seed', '4294967296'],
      '--seed takes a whole number from 0 to 4294967295',
    ],
    ['shifts without end', [sample, '--shifts', 'Infinity'], '--shifts takes a positive number'],
  ])('answers %s with a message and the usage, not a stack trace', (_case, args, message) => {
    const result = run('sim', ...args)

    expect(result.status).toBe(1)
    expect(result.stderr).toContain(message)
    expect(result.stderr).toContain('usage: npm run sim --')
    expect(result.stderr).not.toMatch(/\n\s+at /)
  })

  it('lists what is wrong with a line that is not valid', () => {
    const broken = join(work, 'broken.json')
    writeFileSync(broken, JSON.stringify({ ...JSON.parse(readFileSync(sample, 'utf8')), shiftSeconds: -1, notes: 'x' }))

    const result = run('sim', broken)

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('shiftSeconds: expected a positive number')
    expect(result.stderr).toContain('notes: unknown field')
  })
})

describe('floor, calibrate and validate', () => {
  beforeAll(() => {
    run('floor', sample, '--shifts', '3', '--no-shared-operator')
  })

  it('records a run per shift, named for the effect that was off', () => {
    const files = readdirSync(join(work, 'runs')).filter((file) => file.includes('-floor-'))
    expect(files).toEqual([1, 2, 3].map((seed) => `sample-floor-no-shared-operator-${seed}.jsonl`))
  })

  it('does not overwrite those when recording with every effect on', () => {
    const before = readFileSync(join(work, 'runs/sample-floor-no-shared-operator-1.jsonl'), 'utf8')
    run('floor', sample)
    expect(readFileSync(join(work, 'runs/sample-floor-no-shared-operator-1.jsonl'), 'utf8')).toBe(before)
    expect(readdirSync(join(work, 'runs'))).toContain('sample-floor-1.jsonl')
  })

  it('calibrates on runs and writes a line the simulator accepts', () => {
    const result = run('calibrate', sample, 'runs/sample-floor-no-shared-operator-1.jsonl')
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Bracket line: calibrated on 1 run')

    const simulated = run('sim', 'runs/sample-floor-no-shared-operator-1.calibrated.json')
    expect(simulated.status).toBe(0)
  })

  it('validates against the last run and writes the validation', () => {
    const runs = [1, 2, 3].map((seed) => `runs/sample-floor-no-shared-operator-${seed}.jsonl`)
    const result = run('validate', sample, ...runs, '--replications', '10')

    expect(result.status).toBe(0)
    expect(result.stdout).toMatch(/^(Holds|Does not hold)\. Error score \d+\.\d\d/m)
    const validation = JSON.parse(
      readFileSync(join(work, 'runs/sample-floor-no-shared-operator-3.validation.json'), 'utf8'),
    )
    expect(validation.prediction).toEqual({ seed: 1, replications: 10, durationSeconds: 27_000 })
    expect(validation.sensitivities.length).toBeGreaterThan(0)
  })

  it.each([
    ['calibrate', ['runs/sample-sim-3.report.json'], 'is not a run'],
    ['calibrate', [], 'give the nominal line and at least one run of it'],
    [
      'validate',
      ['runs/sample-floor-no-shared-operator-1.jsonl'],
      'at least one run to calibrate on, and a run to try the model against',
    ],
    [
      'validate',
      ['runs/sample-floor-no-shared-operator-1.jsonl', 'runs/sample-floor-no-shared-operator-1.jsonl'],
      'is one of the runs it is calibrated on',
    ],
  ])('%s answers a mistake in its runs with a message', (command, runs, message) => {
    const result = run(command, sample, ...runs)

    expect(result.status).toBe(1)
    expect(result.stderr).toContain(message)
    expect(result.stderr).not.toMatch(/\n\s+at /)
  })

  it('refuses a run of another model of the same name', () => {
    run('sim', 'runs/sample-floor-no-shared-operator-1.calibrated.json', '--seed', '8')
    const result = run('calibrate', sample, 'runs/sample-floor-no-shared-operator-1.calibrated-sim-8.jsonl')

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('is a run of another version of "Bracket line"')
  })
})
