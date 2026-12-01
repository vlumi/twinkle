import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { nominalMapNumbers, reportMapNumbers } from '../../core/map/numbers.ts'
import { sampleLine } from '../../core/model/sample.ts'
import { measure } from '../../core/run/measure.ts'
import { simulate } from '../../core/sim/simulate.ts'
import { LineMap } from './LineMap.tsx'

const line = sampleLine()
const nominal = nominalMapNumbers(line)

describe('the map, with nominal numbers', () => {
  it('is an image named after the line', () => {
    render(<LineMap model={line} columns={[nominal]} />)
    expect(screen.getByRole('img', { name: 'Value stream map of Bracket line' })).toBeInTheDocument()
  })

  it('draws the supplier, the customer and production control with what flows between them', () => {
    render(<LineMap model={line} columns={[nominal]} />)
    expect(screen.getByText('Steel service center')).toBeInTheDocument()
    expect(screen.getByText('64 every 1 h')).toBeInTheDocument()
    expect(screen.getByText('Assembly plant')).toBeInTheDocument()
    expect(screen.getByText('480 per shift')).toBeInTheDocument()
    expect(screen.getByText('takt 56.3 s · batches of 30')).toBeInTheDocument()
  })

  it('draws a box for every process, with its data box', () => {
    render(<LineMap model={line} columns={[nominal]} />)
    const painting = within(screen.getByLabelText('Painting'))
    expect(painting.getByText('1 operator')).toBeInTheDocument()
    expect(painting.getByText('42 s')).toBeInTheDocument()
    expect(painting.getByText('4 min')).toBeInTheDocument()
    expect(painting.getByText('92 %')).toBeInTheDocument()
    expect(painting.getByText('93 %')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Assembly')).getByText('2 operators')).toBeInTheDocument()
  })

  it('shows a dash for the changeover of a process that has none', () => {
    render(<LineMap model={line} columns={[nominal]} />)
    expect(within(screen.getByLabelText('Welding')).getByText('–')).toBeInTheDocument()
  })

  it('draws the stock in front of every process and the customer, with the room there is for it', () => {
    render(<LineMap model={line} columns={[nominal]} />)
    const beforePainting = within(screen.getByLabelText('Stock in front of Painting'))
    expect(beforePainting.getByText('25')).toBeInTheDocument()
    expect(beforePainting.getByText('max 60')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Finished goods')).getByText('60')).toBeInTheDocument()
  })

  it('marks the bottleneck', () => {
    render(<LineMap model={line} columns={[nominal]} />)
    expect(within(screen.getByLabelText('Painting')).getByText('bottleneck')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Welding')).queryByText('bottleneck')).not.toBeInTheDocument()
  })

  it('draws the timeline with the wait in each buffer and the totals', () => {
    render(<LineMap model={line} columns={[nominal]} />)
    const timeline = within(screen.getByLabelText('Timeline'))
    expect(timeline.getByText('23.4 min')).toBeInTheDocument()
    const totals = within(screen.getByLabelText('Totals'))
    expect(totals.getByText('nominal')).toBeInTheDocument()
    expect(totals.getByText('3.7 h')).toBeInTheDocument()
    expect(totals.getByText('3.1 min')).toBeInTheDocument()
    expect(totals.getByText('480')).toBeInTheDocument()
  })
})

describe('the map, with a second set of numbers', () => {
  const simulated = reportMapNumbers(measure(simulate(line, { seed: 1, durationSeconds: 27_000 }), line))

  it('shows both in every data box, and both in the totals', () => {
    render(<LineMap model={line} columns={[nominal, simulated]} />)
    const painting = within(screen.getByLabelText('Painting'))
    expect(painting.getByText('nom')).toBeInTheDocument()
    expect(painting.getByText('sim')).toBeInTheDocument()
    const totals = within(screen.getByLabelText('Totals'))
    expect(totals.getByText('nominal')).toBeInTheDocument()
    expect(totals.getByText('simulated')).toBeInTheDocument()
  })

  it('takes every number from the sets it is given', () => {
    const doctored = structuredClone(simulated)
    doctored.processes[2]!.cycleSeconds = 77
    doctored.processes[2]!.inbound.stock = 12.34
    doctored.leadTimeSeconds = 7200
    render(<LineMap model={line} columns={[nominal, doctored]} />)

    expect(within(screen.getByLabelText('Painting')).getByText('77 s')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Stock in front of Painting')).getByText('12.3')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Totals')).getByText('2 h')).toBeInTheDocument()
  })
})
