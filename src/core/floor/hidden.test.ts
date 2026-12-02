import { describe, expect, it } from 'vitest'
import { mean } from '../model/distribution.ts'
import { parseLineModel } from '../model/parse.ts'
import { sampleLine } from '../model/sample.ts'
import { ALL_EFFECTS, NO_EFFECTS } from './effects.ts'
import { hiddenLine } from './hidden.ts'

describe('the hidden line', () => {
  it('is the nominal line when every effect is off', () => {
    const hidden = hiddenLine(sampleLine(), NO_EFFECTS)
    expect(hidden.line).toEqual(sampleLine())
    expect(Object.values(hidden.drift).every((drift) => drift === 0)).toBe(true)
    expect(hidden.sharedOperator).toBeUndefined()
  })

  it('is always the same line for the same model', () => {
    expect(hiddenLine(sampleLine(), ALL_EFFECTS)).toEqual(hiddenLine(sampleLine(), ALL_EFFECTS))
  })

  it('is still a valid line', () => {
    const hidden = hiddenLine(sampleLine(), ALL_EFFECTS)
    expect(parseLineModel(JSON.parse(JSON.stringify(hidden.line)))).toMatchObject({ ok: true })
  })

  it('moves every cycle time a little, and keeps the shape of the line', () => {
    const nominal = sampleLine()
    const hidden = hiddenLine(nominal, ALL_EFFECTS).line

    hidden.processes.forEach((process, index) => {
      const ratio = mean(process.cycleTime) / mean(nominal.processes[index]!.cycleTime)
      expect(ratio).not.toBe(1)
      expect(ratio).toBeGreaterThan(0.95)
      expect(ratio).toBeLessThan(1.09)
      expect(process.id).toBe(nominal.processes[index]!.id)
      expect(process.inbound.capacity).toBe(nominal.processes[index]!.inbound.capacity)
    })
  })

  it('makes the failing processes fail differently, and gives failures to no other process', () => {
    const nominal = sampleLine()
    const hidden = hiddenLine(nominal, ALL_EFFECTS).line

    hidden.processes.forEach((process, index) => {
      const nominalFailures = nominal.processes[index]!.failures
      expect(process.failures === undefined).toBe(nominalFailures === undefined)
      if (process.failures && nominalFailures) expect(process.failures).not.toEqual(nominalFailures)
    })
  })

  it('slows every process down over the shift, each by its own share', () => {
    const drift = Object.values(hiddenLine(sampleLine(), ALL_EFFECTS).drift)
    expect(drift.every((share) => share >= 0.02 && share <= 0.08)).toBe(true)
    expect(new Set(drift).size).toBe(drift.length)
  })

  it('puts the two least loaded processes under one operator', () => {
    expect(hiddenLine(sampleLine(), ALL_EFFECTS).sharedOperator).toEqual(['packing', 'stamping'])
  })

  it('switches each effect on its own', () => {
    const noiseOnly = hiddenLine(sampleLine(), { ...NO_EFFECTS, noise: true })
    expect(noiseOnly.line).not.toEqual(sampleLine())
    expect(noiseOnly.sharedOperator).toBeUndefined()

    const driftOnly = hiddenLine(sampleLine(), { ...NO_EFFECTS, drift: true })
    expect(driftOnly.line).toEqual(sampleLine())
    expect(driftOnly.drift.painting).toBeGreaterThan(0)
  })
})
