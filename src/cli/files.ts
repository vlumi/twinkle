import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import type { LineModel } from '../core/model/line.ts'
import { parseLineModel } from '../core/model/parse.ts'
import { toJsonl } from '../core/run/jsonl.ts'
import type { Run } from '../core/run/run.ts'

export class UsageError extends Error {}

export function readLine(path: string): LineModel {
  const result = parseLineModel(readJson(path))
  if (result.ok) return result.model
  const issues = result.issues.map((issue) => `  ${issue.path}: ${issue.message}`)
  throw new UsageError([`${path} is not a valid line:`, ...issues].join('\n'))
}

function readJson(path: string): unknown {
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    throw new UsageError(`cannot read ${path}`)
  }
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
