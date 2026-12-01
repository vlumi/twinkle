import sample from '../../../lines/sample.json' with { type: 'json' }
import type { LineModel } from './line.ts'
import { parseLineModel } from './parse.ts'

/** The sample line, parsed: the fixture the core's tests share. */
export function sampleLine(): LineModel {
  const result = parseLineModel(JSON.parse(JSON.stringify(sample)))
  if (!result.ok) throw new Error(`lines/sample.json is not a valid line: ${JSON.stringify(result.issues)}`)
  return result.model
}
