import { expect, it } from 'vitest'
import { sampleLine } from '../model/sample.ts'
import { simulate } from '../sim/simulate.ts'
import { measure } from './measure.ts'
import { summarize } from './summary.ts'

it('fits a report of the sample line on one screen', () => {
  const line = sampleLine()
  const report = measure(simulate(line, { seed: 1, durationSeconds: 27_000 * 2 }), line)

  const lines = summarize(report, line).split('\n')

  expect(lines[0]).toBe('Bracket line: simulation, seed 1, 2 shifts (15 h)')
  expect(lines).toContain('Demand       480 per shift, takt 56.3 s')
  expect(lines.find((each) => each.startsWith('Bottleneck'))).toBe('Bottleneck   Painting')
  expect(
    lines.filter((each) => /^(Stamping|Welding|Painting|Assembly|Inspection and packing|Finished goods) /.test(each)),
  ).toHaveLength(6)
  expect(lines.length).toBeLessThanOrEqual(24)
  expect(Math.max(...lines.map((each) => each.length))).toBeLessThanOrEqual(100)
})
