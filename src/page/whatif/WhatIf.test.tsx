import { render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import sample from '../../../lines/sample.json' with { type: 'json' }
import App from '../App.tsx'

async function add(change: string) {
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Add a change' }), change)
}

async function set(field: string, value: string) {
  const input = screen.getByRole('spinbutton', { name: field })
  await userEvent.clear(input)
  await userEvent.type(input, `${value}{Enter}`)
}

function outcome(measure: string): string[] {
  const row = within(screen.getByRole('table', { name: 'Outcome of the what-if' })).getByRole('row', {
    name: new RegExp(`^${measure}`),
  })
  return within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent!)
}

/** Without a floor run the what-if is tried on the nominal model, whose numbers these tests know. */
async function renderOnNominalModel() {
  render(<App />)
  await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
}

describe('what if', () => {
  it('offers every lever the line has, with its current value', async () => {
    await renderOnNominalModel()
    const options = within(screen.getByRole('combobox', { name: 'Add a change' })).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(
      expect.arrayContaining([
        'Line: batch size (30 pieces)',
        'Line: demand (480 per shift)',
        'Painting: cycle time (42 s)',
        'Painting: time to repair (5 min)',
        'Finished goods: buffer capacity (200 pieces)',
      ]),
    )
    expect(options.map((option) => option.textContent)).not.toContain('Welding: changeover')
  })

  it('shows one map until something is changed', async () => {
    await renderOnNominalModel()
    expect(screen.getAllByRole('group', { name: /stream map of/ })).toHaveLength(1)
  })

  it('starts a change from the current value, which changes nothing yet', async () => {
    await renderOnNominalModel()
    await add('Painting: cycle time (42 s)')

    expect(within(screen.getByRole('list', { name: 'Changes' })).getByText('was 42 s')).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Painting: cycle time, s' })).toHaveValue(42)
    const [baseline, whatIf, against] = outcome('Lead time')
    expect(whatIf).toBe(baseline)
    expect(against).toBe('no clear difference')
    expect(outcome('Bottleneck')).toEqual(['Painting', 'Painting', 'stays'])
  })

  it('draws the what-if as one more map, with the numbers before and after the changes in every box', async () => {
    await renderOnNominalModel()
    await add('Painting: cycle time (42 s)')
    await set('Painting: cycle time, s', '30')

    expect(screen.getAllByRole('group', { name: /stream map of/ })).toHaveLength(2)
    const whatIf = within(screen.getByRole('group', { name: 'What if: value stream map of Bracket line' }))
    const painting = within(whatIf.getByLabelText('Painting'))
    for (const text of ['after', '42 s', '30 s']) expect(painting.getByText(text)).toBeInTheDocument()
    const totals = within(whatIf.getByLabelText('Totals'))
    for (const text of ['before', 'after']) expect(totals.getByText(text)).toBeInTheDocument()
    expect(whatIf.getByRole('group', { name: 'Timeline, after' })).toBeInTheDocument()
  })

  it('moves the bottleneck when the bottleneck is relieved', async () => {
    await renderOnNominalModel()
    await add('Painting: cycle time (42 s)')
    await set('Painting: cycle time, s', '30')

    expect(outcome('Bottleneck')).toEqual(['Painting', 'Welding', 'moved'])
    const whatIf = within(screen.getByRole('group', { name: 'What if: value stream map of Bracket line' }))
    expect(within(whatIf.getByLabelText('Welding')).getByText('bottleneck')).toBeInTheDocument()
    expect(within(whatIf.getByLabelText('Painting')).queryByText('bottleneck')).not.toBeInTheDocument()
    expect(within(whatIf.getByLabelText('Painting')).getByText('was bottleneck')).toBeInTheDocument()
  })

  it('adds a machine to a process, and shows how many it has on the map', async () => {
    await renderOnNominalModel()
    await add('Painting: machines (1 machine)')
    await set('Painting: machines, machines', '2')

    expect(outcome('Bottleneck')).toEqual(['Painting', 'Welding', 'moved'])
    const whatIf = within(screen.getByRole('group', { name: 'What if: value stream map of Bracket line' }))
    const painting = whatIf.getByLabelText('Painting')
    expect(within(painting).getByText('×2')).toBeInTheDocument()
    expect(within(painting).getByText('1 operator each')).toBeInTheDocument()
    expect(painting.querySelectorAll('rect')).toHaveLength(2)
    const welding = whatIf.getByLabelText('Welding')
    expect(within(welding).getByText('1 operator')).toBeInTheDocument()
    expect(welding.querySelectorAll('rect')).toHaveLength(1)
  })

  it('says that demand holds the line back when no process does', async () => {
    await renderOnNominalModel()
    await add('Painting: cycle time (42 s)')
    await set('Painting: cycle time, s', '30')
    await add('Welding: cycle time (46 s)')
    await set('Welding: cycle time, s', '43')

    expect(outcome('Bottleneck')).toEqual(['Painting', 'none, the line keeps up with demand', 'moved'])
  })

  it('says what the outcome is a mean of, and which single runs the map shows', async () => {
    await renderOnNominalModel()
    await add('Painting: cycle time (42 s)')

    expect(
      screen.getByText(/^Means over 10 simulated runs of 37 h 30 min each, seeds from 1, on the nominal model\./),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Simulated: Bracket line, seed 1, 37 h 30 min.')).toHaveLength(3)
  })

  it('draws the what-if map from the changed line', async () => {
    await renderOnNominalModel()
    await add('Line: batch size (30 pieces)')
    await set('Line: batch size, pieces', '10')

    const whatIf = within(screen.getByRole('group', { name: 'What if: value stream map of Bracket line' }))
    expect(whatIf.getByText('takt 56.3 s · batches of 10')).toBeInTheDocument()
  })

  it('drops the changes when the floor, and with it the baseline they were made on, changes', async () => {
    render(<App />)
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Add a change' }),
      within(screen.getByRole('combobox', { name: 'Add a change' })).getByRole('option', {
        name: /^Painting: cycle time/,
      }),
    )
    expect(within(screen.getByRole('list', { name: 'Changes' })).getAllByRole('listitem')).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))

    expect(within(screen.getByRole('list', { name: 'Changes' })).queryAllByRole('listitem')).toHaveLength(0)
  })

  it('does not offer a lever that is already being changed', async () => {
    await renderOnNominalModel()
    await add('Painting: cycle time (42 s)')

    const options = within(screen.getByRole('combobox', { name: 'Add a change' })).getAllByRole('option')
    expect(options.map((option) => option.textContent)).not.toContain('Painting: cycle time (42 s)')
  })

  it('goes back to one map when the last change is removed', async () => {
    await renderOnNominalModel()
    await add('Painting: cycle time (42 s)')
    await userEvent.click(screen.getByRole('button', { name: 'Remove Painting: cycle time' }))

    expect(screen.getAllByRole('group', { name: /stream map of/ })).toHaveLength(1)
    expect(screen.queryByRole('table', { name: 'Outcome of the what-if' })).not.toBeInTheDocument()
  })

  it('drops the changes when another line is loaded', async () => {
    await renderOnNominalModel()
    await add('Painting: cycle time (42 s)')
    const file = new File([JSON.stringify({ ...sample, name: 'Other line' })], 'other.json')

    await userEvent.upload(screen.getByLabelText('Load a line…'), file)

    expect(await screen.findByRole('group', { name: 'Value stream map of Other line' })).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: /stream map of/ })).toHaveLength(1)
  })
})
