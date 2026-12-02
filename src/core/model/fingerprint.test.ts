import { describe, expect, it } from 'vitest'
import { fingerprint } from './fingerprint.ts'
import type { LineModel } from './line.ts'
import { sampleLine } from './sample.ts'

describe('the fingerprint of a model', () => {
  it('is fourteen hexadecimal digits', () => {
    expect(fingerprint(sampleLine())).toMatch(/^[0-9a-f]{14}$/)
  })

  it('is the same for the same content', () => {
    expect(fingerprint(sampleLine())).toBe(fingerprint(sampleLine()))
  })

  it('does not depend on the order the fields are written in', () => {
    const line = sampleLine()
    const reordered = Object.fromEntries(Object.entries(line).toReversed()) as unknown as LineModel
    expect(fingerprint(reordered)).toBe(fingerprint(line))
  })

  it('is the same whether an absent field is left out or undefined', () => {
    const line = sampleLine()
    const explicit = { ...line, processes: line.processes.map((process) => ({ failures: undefined, ...process })) }
    expect(fingerprint(explicit)).toBe(fingerprint(line))
  })

  it('changes with any number in the model, though the name stays', () => {
    const line = sampleLine()
    const changed = sampleLine()
    changed.processes[2]!.cycleTime = { kind: 'lognormal', mean: 42.001, sd: 4 }
    expect(changed.name).toBe(line.name)
    expect(fingerprint(changed)).not.toBe(fingerprint(line))
  })

  it('changes with the order of the processes', () => {
    const line = sampleLine()
    const swapped = { ...line, processes: line.processes.toReversed() }
    expect(fingerprint(swapped)).not.toBe(fingerprint(line))
  })
})
