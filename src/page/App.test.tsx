import { render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import sample from '../../lines/sample.json' with { type: 'json' }
import { ALL_EFFECTS } from '../core/floor/effects.ts'
import { recordShift } from '../core/floor/record.ts'
import { fingerprint } from '../core/model/fingerprint.ts'
import { sampleLine } from '../core/model/sample.ts'
import { toJsonl } from '../core/run/jsonl.ts'
import { simulate } from '../core/sim/simulate.ts'
import App from './App.tsx'

function totals() {
  return within(screen.getByLabelText('Totals'))
}

function paintingLoad(): string[] {
  const texts = within(screen.getByLabelText('Painting')).getAllByText(/ %$/)
  return texts.map((text) => text.textContent!)
}

describe('the page', () => {
  it('opens on the sample line with nominal, simulated and measured numbers', () => {
    render(<App />)
    expect(screen.getByRole('group', { name: 'Value stream map of Bracket line' })).toBeInTheDocument()
    expect(totals().getByText('nominal')).toBeInTheDocument()
    expect(totals().getByText('simulated')).toBeInTheDocument()
    expect(totals().getByText('measured')).toBeInTheDocument()
  })

  it('names the model behind each set of numbers by its fingerprint', () => {
    render(<App />)
    const short = fingerprint(sampleLine()).slice(0, 7)
    expect(screen.getAllByText(`model ${short}`)).toHaveLength(2)
  })

  it('says where the simulated and the measured numbers came from', () => {
    render(<App />)
    expect(screen.getByText('Simulated: Bracket line, seed 1, 37 h 30 min.')).toBeInTheDocument()
    expect(screen.getByText('Measured: Bracket line, seed 1, 7 h 30 min.')).toBeInTheDocument()
  })

  it('simulates again when the seed changes', async () => {
    render(<App />)
    const before = paintingLoad()

    const seed = screen.getByRole('spinbutton', { name: 'Seed' })
    await userEvent.clear(seed)
    await userEvent.type(seed, '7{Enter}')

    expect(screen.getByText('Simulated: Bracket line, seed 7, 37 h 30 min.')).toBeInTheDocument()
    expect(paintingLoad()).not.toEqual(before)
  })

  it('simulates for as many shifts as asked', async () => {
    render(<App />)
    const shifts = screen.getByRole('spinbutton', { name: 'Shifts' })
    await userEvent.clear(shifts)
    await userEvent.type(shifts, '2{Enter}')
    expect(screen.getByText('Simulated: Bracket line, seed 1, 15 h.')).toBeInTheDocument()
  })

  it('keeps the last good number while the field holds something that is not one', async () => {
    render(<App />)
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Shifts' }))
    expect(screen.getByText('Simulated: Bracket line, seed 1, 37 h 30 min.')).toBeInTheDocument()
  })

  it('does not take the digits on the way to a number for the number', async () => {
    render(<App />)
    const shifts = screen.getByRole('spinbutton', { name: 'Shifts' })
    await userEvent.clear(shifts)
    await userEvent.type(shifts, '12')
    expect(screen.getByText('Simulated: Bracket line, seed 1, 37 h 30 min.')).toBeInTheDocument()

    await userEvent.tab()
    expect(screen.getByText('Simulated: Bracket line, seed 1, 90 h.')).toBeInTheDocument()
  })

  it('records a shift again with the seed it had before the run was cleared', async () => {
    render(<App />)
    const seed = screen.getByRole('spinbutton', { name: 'Shift seed' })
    await userEvent.clear(seed)
    await userEvent.type(seed, '4{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))

    await userEvent.click(screen.getByRole('button', { name: 'Record a shift' }))

    expect(screen.getByRole('spinbutton', { name: 'Shift seed' })).toHaveValue(4)
  })

  it('records another shift when the shift seed changes', async () => {
    render(<App />)
    const seed = screen.getByRole('spinbutton', { name: 'Shift seed' })
    await userEvent.clear(seed)
    await userEvent.type(seed, '4{Enter}')
    expect(screen.getByText('Measured: Bracket line, seed 4, 7 h 30 min.')).toBeInTheDocument()
  })

  it('records the shift again without an effect that is switched off', async () => {
    render(<App />)
    const stock = () => within(screen.getByLabelText('Stock in front of Stamping')).getAllByText(/^\d/)[2]!.textContent
    const withOperatorShared = stock()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Shared operator' }))

    expect(stock()).not.toBe(withOperatorShared)
  })

  it('drops the measured numbers when the run is cleared, and records one again when asked', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(totals().queryByText('measured')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Record a shift' }))
    expect(totals().getByText('measured')).toBeInTheDocument()
  })
})

describe('the page, loading files', () => {
  it('shows a line loaded from a file', async () => {
    render(<App />)
    const other = { ...sample, name: 'Other line' }
    const file = new File([JSON.stringify(other)], 'other.json', { type: 'application/json' })

    await userEvent.upload(screen.getByLabelText('Load a line…'), file)

    expect(await screen.findByRole('group', { name: 'Value stream map of Other line' })).toBeInTheDocument()
  })

  it('says what is wrong with a file that is not a line, and keeps the line it had', async () => {
    render(<App />)
    const broken = { ...sample, shiftSeconds: -1 }
    const file = new File([JSON.stringify(broken)], 'broken.json', { type: 'application/json' })

    await userEvent.upload(screen.getByLabelText('Load a line…'), file)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'broken.json is not a valid line. shiftSeconds: expected a positive number',
    )
    expect(screen.getByRole('group', { name: 'Value stream map of Bracket line' })).toBeInTheDocument()
  })

  it('measures a run loaded from a file', async () => {
    render(<App />)
    const run = recordShift(sampleLine(), { seed: 42, effects: ALL_EFFECTS })
    const file = new File([toJsonl(run)], 'shift-42.jsonl')

    await userEvent.upload(screen.getByLabelText('Load a run…'), file)

    expect(await screen.findByText('Measured: Bracket line, seed 42, 7 h 30 min.')).toBeInTheDocument()
    expect(screen.getByText('shift-42.jsonl')).toBeInTheDocument()
  })

  it('refuses a run of another line', async () => {
    render(<App />)
    const run = { ...recordShift(sampleLine(), { seed: 1, effects: ALL_EFFECTS }), line: 'Other line' }
    const file = new File([toJsonl(run)], 'other.jsonl')

    await userEvent.upload(screen.getByLabelText('Load a run…'), file)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'other.jsonl cannot be used as a run: it is a run of "Other line", not of "Bracket line".',
    )
  })

  it('refuses a run recorded on another version of the line', async () => {
    render(<App />)
    const older = sampleLine()
    older.customer.demandPerShift = 450
    const file = new File([toJsonl(recordShift(older, { seed: 1, effects: ALL_EFFECTS }))], 'older.jsonl')

    await userEvent.upload(screen.getByLabelText('Load a run…'), file)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'older.jsonl cannot be used as a run: it is a run of another version of "Bracket line".',
    )
  })

  it('refuses a simulated run as a measurement', async () => {
    render(<App />)
    const run = simulate(sampleLine(), { seed: 9, durationSeconds: 27_000 })
    const file = new File([toJsonl(run)], 'sample-sim-9.jsonl')

    await userEvent.upload(screen.getByLabelText('Load a run…'), file)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'sample-sim-9.jsonl cannot be used as a run: it is a simulated run, and a measurement has to come from the floor.',
    )
    expect(within(screen.getByLabelText('Totals')).getAllByText('simulated')).toHaveLength(1)
  })

  it('takes the complaint about a file away once the floor is changed', async () => {
    render(<App />)
    await userEvent.upload(screen.getByLabelText('Load a run…'), new File(['not a run'], 'notes.jsonl'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Drift' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('refuses a file that is not a run', async () => {
    render(<App />)
    const file = new File(['not a run'], 'notes.jsonl')

    await userEvent.upload(screen.getByLabelText('Load a run…'), file)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'notes.jsonl cannot be used as a run: line 1 is not JSON.',
    )
  })
})
