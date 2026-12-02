import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { nominalMapNumbers, reportMapNumbers } from '../../core/map/numbers.ts'
import { sampleLine } from '../../core/model/sample.ts'
import { measure } from '../../core/run/measure.ts'
import { simulate } from '../../core/sim/simulate.ts'
import { CONTROL, ICON, layoutOf } from './layout.ts'
import { sourceColumn } from './column.ts'
import { LineMap } from './LineMap.tsx'

const line = sampleLine()
const nominal = nominalMapNumbers(line)

describe('the map, with nominal numbers', () => {
  it('is a group named after the line, whose parts can be reached', () => {
    render(<LineMap model={line} columns={[nominal].map(sourceColumn)} />)
    expect(screen.getByRole('group', { name: 'Value stream map of Bracket line' })).toBeInTheDocument()
  })

  it('draws the supplier, the customer and production control with what flows between them', () => {
    render(<LineMap model={line} columns={[nominal].map(sourceColumn)} />)
    expect(screen.getByText('Steel service center')).toBeInTheDocument()
    expect(screen.getByText('64 every 1 h')).toBeInTheDocument()
    expect(screen.getByText('Assembly plant')).toBeInTheDocument()
    expect(screen.getByText('480 per shift')).toBeInTheDocument()
    expect(screen.getByText('takt 56.3 s · batches of 30')).toBeInTheDocument()
  })

  it('draws a box for every process, with its data box', () => {
    render(<LineMap model={line} columns={[nominal].map(sourceColumn)} />)
    const painting = within(screen.getByLabelText('Painting'))
    expect(painting.getByText('1 operator')).toBeInTheDocument()
    expect(painting.getByText('42 s')).toBeInTheDocument()
    expect(painting.getByText('4 min')).toBeInTheDocument()
    expect(painting.getByText('92 %')).toBeInTheDocument()
    expect(painting.getByText('93 %')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Assembly')).getByText('2 operators')).toBeInTheDocument()
  })

  it('shows a dash for the changeover of a process that has none', () => {
    render(<LineMap model={line} columns={[nominal].map(sourceColumn)} />)
    expect(within(screen.getByLabelText('Welding')).getByText('–')).toBeInTheDocument()
  })

  it('draws the stock in front of every process and the customer, with the room there is for it', () => {
    render(<LineMap model={line} columns={[nominal].map(sourceColumn)} />)
    const beforePainting = within(screen.getByLabelText('Stock in front of Painting'))
    expect(beforePainting.getByText('25')).toBeInTheDocument()
    expect(beforePainting.getByText('max 60')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Finished goods')).getByText('60')).toBeInTheDocument()
  })

  it('marks the bottleneck', () => {
    render(<LineMap model={line} columns={[nominal].map(sourceColumn)} />)
    expect(within(screen.getByLabelText('Painting')).getByText('bottleneck')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Welding')).queryByText('bottleneck')).not.toBeInTheDocument()
  })

  it('draws the timeline with the wait in each buffer and the totals', () => {
    render(<LineMap model={line} columns={[nominal].map(sourceColumn)} />)
    const timeline = within(screen.getByLabelText(/^Timeline/))
    expect(timeline.getByText('23.4 min')).toBeInTheDocument()
    const totals = within(screen.getByLabelText('Totals'))
    expect(totals.getByText('nominal')).toBeInTheDocument()
    expect(totals.getByText('3.7 h')).toBeInTheDocument()
    expect(totals.getByText('3 min')).toBeInTheDocument()
    expect(totals.getByText('480')).toBeInTheDocument()
  })
})

describe('the map of a line of one process', () => {
  const short = sampleLine()
  short.processes = [short.processes[0]!]
  short.schedule.pacemaker = 'stamping'

  it('keeps the supplier, production control and the customer apart', () => {
    const layout = layoutOf(1)
    const controlLeft = layout.controlCenter - CONTROL.width / 2
    const controlRight = layout.controlCenter + CONTROL.width / 2
    expect(controlLeft).toBeGreaterThan(layout.supplierCenter + ICON.width / 2)
    expect(controlRight).toBeLessThan(layout.customerCenter - ICON.width / 2)
    expect(layout.width).toBeGreaterThan(layout.customerCenter + ICON.width / 2)
  })

  it('is drawn', () => {
    render(<LineMap model={short} columns={[nominalMapNumbers(short)].map(sourceColumn)} />)
    expect(screen.getByRole('group', { name: 'Stamping' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Finished goods' })).toBeInTheDocument()
  })
})

describe('the map, to someone who cannot see it', () => {
  it('offers every part by name and says which source each stock figure is from', () => {
    const simulated = reportMapNumbers(measure(simulate(line, { seed: 1, durationSeconds: 27_000 }), line))
    render(<LineMap model={line} columns={[nominal, simulated].map(sourceColumn)} />)

    for (const name of ['Production control', 'Painting', 'Stock in front of Painting', 'Finished goods', 'Totals']) {
      expect(screen.getByRole('group', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('group', { name: 'Timeline, simulated' })).toBeInTheDocument()
    const stock = within(screen.getByRole('group', { name: 'Stock in front of Painting' }))
    expect(stock.getByLabelText('nominal: 25')).toBeInTheDocument()
    expect(stock.getByLabelText(/^simulated: /)).toBeInTheDocument()
  })
})

describe('the map, with a second set of numbers', () => {
  const simulated = reportMapNumbers(measure(simulate(line, { seed: 1, durationSeconds: 27_000 }), line))

  it('shows both in every data box, and both in the totals', () => {
    render(<LineMap model={line} columns={[nominal, simulated].map(sourceColumn)} />)
    const painting = within(screen.getByLabelText('Painting'))
    expect(painting.getByText('nom')).toBeInTheDocument()
    expect(painting.getByText('sim')).toBeInTheDocument()
    const totals = within(screen.getByLabelText('Totals'))
    expect(totals.getByText('nominal')).toBeInTheDocument()
    expect(totals.getByText('simulated')).toBeInTheDocument()
  })

  it('takes every number from the sets it is given', () => {
    const doctored = structuredClone(simulated)
    Object.assign(doctored.processes[2]!, { cycleSeconds: 77, changeoverSeconds: 333, uptime: 0.611, load: 0.722 })
    doctored.processes[2]!.inbound = { stock: 12.34, waitingSeconds: 4440 }
    doctored.finishedGoods = { stock: 5.55, waitingSeconds: 8880 }
    Object.assign(doctored, { leadTimeSeconds: 7200, valueAddedSeconds: 99, throughputPerShift: 123.4 })
    doctored.bottleneck = 'welding'
    render(<LineMap model={line} columns={[doctored].map(sourceColumn)} />)

    const painting = within(screen.getByLabelText('Painting'))
    for (const text of ['77 s', '5.5 min', '61 %', '72 %']) expect(painting.getByText(text)).toBeInTheDocument()
    expect(painting.queryByText('bottleneck')).not.toBeInTheDocument()
    expect(within(screen.getByLabelText('Welding')).getByText('bottleneck')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Stock in front of Painting')).getByText('12.3')).toBeInTheDocument()
    expect(within(screen.getByLabelText('Finished goods')).getByText('5.5')).toBeInTheDocument()
    const timeline = within(screen.getByLabelText(/^Timeline/))
    for (const text of ['74 min', '2.5 h', '77 s']) expect(timeline.getByText(text)).toBeInTheDocument()
    const totals = within(screen.getByLabelText('Totals'))
    for (const text of ['2 h', '99 s', '123.4']) expect(totals.getByText(text)).toBeInTheDocument()
  })
})
