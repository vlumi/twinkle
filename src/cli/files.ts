import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { InputError } from '../core/input-error.ts'
import { fingerprint } from '../core/model/fingerprint.ts'
import type { LineModel } from '../core/model/line.ts'
import { parseLineModel } from '../core/model/parse.ts'
import { fromJsonl, toJsonl } from '../core/run/jsonl.ts'
import type { Run } from '../core/run/run.ts'

export class UsageError extends Error {}

export function readLine(path: string): LineModel {
  const result = parseLineModel(readJson(path))
  if (result.ok) return result.model
  const issues = result.issues.map((issue) => `  ${issue.path}: ${issue.message}`)
  throw new UsageError([`${path} is not a valid line:`, ...issues].join('\n'))
}

/** A run of the line given: one recorded on another line would be measured against the wrong processes. */
export function readRun(path: string, model: LineModel): Run {
  let run: Run
  try {
    run = fromJsonl(readText(path))
  } catch (error) {
    if (!(error instanceof InputError)) throw error
    throw new UsageError(`${path} is not a run: ${error.message}`)
  }
  if (run.line !== model.name) throw new UsageError(`${path} is a run of "${run.line}", not of "${model.name}"`)
  if (run.model !== fingerprint(model)) {
    throw new UsageError(
      `${path} is a run of another version of "${model.name}" (model ${run.model}, not ${fingerprint(model)})`,
    )
  }
  return run
}

function readText(path: string): string {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    throw new UsageError(`cannot read ${path}`)
  }
}

function readJson(path: string): unknown {
  const text = readText(path)
  try {
    return JSON.parse(text)
  } catch {
    throw new UsageError(`${path} is not JSON`)
  }
}

/** `lines/sample.json` → `sample` */
export function stem(path: string): string {
  return basename(path, extname(path))
}

export function writeRun(path: string, run: Run): void {
  write(path, toJsonl(run))
}

export function writeJson(path: string, value: unknown): void {
  write(path, JSON.stringify(value, null, 2) + '\n')
}

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

export function inRuns(name: string): string {
  return join('runs', name)
}
