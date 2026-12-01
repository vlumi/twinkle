import { describe, expect, it } from 'vitest'
import type { Scenario } from '../../core/scenario/scenario.ts'
import { readScenarios, writeScenarios } from './storage.ts'

const scenario: Scenario = {
  name: 'Faster painting',
  changes: [{ target: 'painting', lever: 'cycle time', value: 36 }],
}

describe('saved scenarios', () => {
  it('come back as they were saved', () => {
    writeScenarios('Bracket line', [scenario])
    expect(readScenarios('Bracket line')).toEqual([scenario])
  })

  it('are kept per line', () => {
    writeScenarios('Bracket line', [scenario])
    expect(readScenarios('Other line')).toEqual([])
  })

  it('are none when nothing was saved', () => {
    expect(readScenarios('Bracket line')).toEqual([])
  })

  it('are none when what is stored is not scenarios', () => {
    localStorage.setItem('twinkle:scenarios:Bracket line', 'not json')
    expect(readScenarios('Bracket line')).toEqual([])
    localStorage.setItem('twinkle:scenarios:Bracket line', '{"name":"x"}')
    expect(readScenarios('Bracket line')).toEqual([])
  })

  it('leave out an entry that is not a scenario', () => {
    localStorage.setItem(
      'twinkle:scenarios:Bracket line',
      JSON.stringify([scenario, { name: 'broken', changes: [{}] }]),
    )
    expect(readScenarios('Bracket line')).toEqual([scenario])
  })
})
