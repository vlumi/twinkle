import { render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from '../App.tsx'

async function tryChange(change: RegExp, field: RegExp, value: string) {
  const select = screen.getByRole('combobox', { name: 'Add a change' })
  const option = within(select).getByRole('option', { name: change })
  await userEvent.selectOptions(select, option)
  const input = screen.getByRole('spinbutton', { name: field })
  await userEvent.clear(input)
  await userEvent.type(input, `${value}{Enter}`)
}

async function removeChanges() {
  for (const button of screen.queryAllByRole('button', { name: /^Remove / })) await userEvent.click(button)
}

async function save(name: string) {
  await userEvent.type(screen.getByRole('textbox', { name: 'Scenario name' }), name)
  await userEvent.click(screen.getByRole('button', { name: 'Save as a scenario' }))
}

async function saveScenario(name: string, change: RegExp, field: RegExp, value: string) {
  await removeChanges()
  await tryChange(change, field, value)
  await save(name)
}

function ranking() {
  return within(screen.getByRole('table', { name: 'Scenarios ranked' }))
}

function rankedNames(): string[] {
  return ranking()
    .getAllByRole('rowheader')
    .map((header) => header.firstChild!.textContent!)
}

const PAINTING_CYCLE = [/^Painting: cycle time/, /^Painting: cycle time, s$/] as const
const PAINTING_REPAIR = [/^Painting: time to repair/, /^Painting: time to repair, s$/] as const
const STAMPING_CYCLE = [/^Stamping: cycle time/, /^Stamping: cycle time, s$/] as const

describe('the twin', () => {
  it('says what it was calibrated on and that it does not hold while an operator is shared', () => {
    render(<App />)
    const twin = within(screen.getByRole('region', { name: 'The twin' }))
    expect(twin.getByText(/Calibrated on 5 recorded shifts \(seeds 2, 3, 4, 5, 6\)/)).toBeInTheDocument()
    expect(twin.getByText(/with 20 simulated shifts, seeds from 1\./)).toBeInTheDocument()
    expect(twin.getByText('Does not hold.')).toBeInTheDocument()
    expect(twin.getByText(/The error lives at Stamping\./)).toBeInTheDocument()
  })

  it('lists where the model and the floor disagree', () => {
    render(<App />)
    const disagreements = within(screen.getByRole('table', { name: 'Where the model and the floor disagree' }))
    expect(disagreements.getAllByRole('rowheader', { name: 'Stamping' }).length).toBeGreaterThan(0)
  })

  it('holds once nothing on the floor is beyond the model', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Shared operator' }))

    const twin = within(screen.getByRole('region', { name: 'The twin' }))
    expect(twin.getByText('Holds.')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Where the model and the floor disagree' })).not.toBeInTheDocument()
  })

  it('is not validated without recorded shifts', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(within(screen.getByRole('region', { name: 'The twin' })).getByText(/^Not validated\./)).toBeInTheDocument()
  })

  it('offers the calibrated values to a what-if, not the nominal ones', () => {
    render(<App />)
    const options = within(screen.getByRole('combobox', { name: 'Add a change' })).getAllByRole('option')
    const painting = options.find((option) => option.textContent!.startsWith('Painting: cycle time'))!
    expect(painting.textContent).not.toBe('Painting: cycle time (42 s)')
    expect(screen.getByText(/^Change the calibrated model/)).toBeInTheDocument()
  })
})

describe('scenarios', () => {
  it('say what the ranking is a mean of', async () => {
    render(<App />)
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')
    await removeChanges()
    expect(
      screen.getByText(/^Means over 10 simulated runs of 37 h 30 min each, seeds from 1, on the calibrated model\./),
    ).toBeInTheDocument()
  })

  it('are none to begin with', () => {
    render(<App />)
    expect(screen.getByText(/^None saved yet\./)).toBeInTheDocument()
  })

  it('cannot be saved without a name', async () => {
    render(<App />)
    await tryChange(...PAINTING_CYCLE, '40')
    expect(screen.getByRole('button', { name: 'Save as a scenario' })).toBeDisabled()
  })

  it('are listed with their changes once saved', async () => {
    render(<App />)
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')

    expect(rankedNames()).toEqual(['Faster painting', 'Baseline'])
    expect(ranking().getByText('Painting: cycle time to 40 s')).toBeInTheDocument()
  })

  it('are ranked best first on output, with the baseline last for reference', async () => {
    render(<App />)
    await saveScenario('Slower painting', ...PAINTING_CYCLE, '50')
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')

    expect(rankedNames()).toEqual(['Faster painting', 'Slower painting', 'Baseline'])
  })

  it('are ranked again on another measure', async () => {
    render(<App />)
    await saveScenario('Slower painting', ...PAINTING_CYCLE, '50')
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')
    expect(rankedNames()).toEqual(['Faster painting', 'Slower painting', 'Baseline'])

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Rank on' }), 'Stock')

    expect(ranking().getByRole('columnheader', { name: 'Stock' })).toBeInTheDocument()
    const stocks = ranking()
      .getAllByRole('row')
      .slice(1, 3)
      .map((row) => Number(within(row).getAllByRole('cell')[0]!.textContent))
    expect(stocks[0]).toBeLessThanOrEqual(stocks[1]!)
  })

  it('say whether the bottleneck stays or moves', async () => {
    render(<App />)
    await saveScenario('Slightly faster painting', ...PAINTING_CYCLE, '44')
    await saveScenario('Much faster painting', ...PAINTING_CYCLE, '30')

    const row = (name: string) => within(ranking().getByRole('row', { name: new RegExp(`^${name}`) }))
    expect(row('Slightly faster painting').getByText('stays at Painting')).toBeInTheDocument()
    expect(row('Much faster painting').getByText(/^moves to /)).toBeInTheDocument()
  })

  it('say so when a scenario makes no clear difference', async () => {
    render(<App />)
    await saveScenario('Barely faster stamping', ...STAMPING_CYCLE, '21.5')

    expect(ranking().getByText('no clear difference')).toBeInTheDocument()
  })

  it('are not supported where the model is wrong about the floor', async () => {
    render(<App />)
    await saveScenario('Faster stamping', ...STAMPING_CYCLE, '20')

    const row = within(ranking().getByRole('row', { name: /^Faster stamping/ }))
    expect(row.getByText('Unsupported')).toBeInTheDocument()
    expect(row.getByText(/^The model is wrong about Stamping \(/)).toBeInTheDocument()
  })

  it('are supported for a small step on a model that holds', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Shared operator' }))
    await saveScenario('Quicker repairs', ...PAINTING_REPAIR, '280')

    expect(within(ranking().getByRole('row', { name: /^Quicker repairs/ })).getByText('Supported')).toBeInTheDocument()
  })

  it('are a stretch when they move far from what was measured', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Shared operator' }))
    await saveScenario('Half the repairs', ...PAINTING_REPAIR, '160')

    const row = within(ranking().getByRole('row', { name: /^Half the repairs/ }))
    expect(row.getByText('Stretched')).toBeInTheDocument()
    expect(row.getByText(/^Moves the time to repair of Painting -\d+ % from what was measured\.$/)).toBeInTheDocument()
  })

  it('are unvalidated when there is no floor run to vouch for the model', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')

    expect(
      within(ranking().getByRole('row', { name: /^Faster painting/ })).getByText('Unvalidated'),
    ).toBeInTheDocument()
  })

  it('can be tried again, which puts their changes back', async () => {
    render(<App />)
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')
    await removeChanges()

    await userEvent.click(screen.getByRole('button', { name: 'Try Faster painting again' }))

    expect(screen.getByRole('spinbutton', { name: PAINTING_CYCLE[1] })).toHaveValue(40)
  })

  it('can be deleted', async () => {
    render(<App />)
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')

    await userEvent.click(screen.getByRole('button', { name: 'Delete Faster painting' }))

    expect(screen.getByText(/^None saved yet\./)).toBeInTheDocument()
  })

  it('replace a scenario of the same name', async () => {
    render(<App />)
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '38')

    expect(rankedNames()).toEqual(['Faster painting', 'Baseline'])
    expect(ranking().getByText('Painting: cycle time to 38 s')).toBeInTheDocument()
  })

  it('are shown, not ranked, when they were saved for a line they do not fit, and can be deleted', async () => {
    localStorage.setItem(
      'twinkle:scenarios:Bracket line',
      JSON.stringify([{ name: 'Faster plating', changes: [{ target: 'plating', lever: 'cycle time', value: 10 }] }]),
    )
    render(<App />)

    const unfit = within(screen.getByRole('list', { name: 'Scenarios that do not fit this line' }))
    expect(unfit.getByText('Faster plating')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Scenarios ranked' })).not.toBeInTheDocument()

    await userEvent.click(unfit.getByRole('button', { name: 'Delete Faster plating' }))

    expect(screen.getByText(/^None saved yet\./)).toBeInTheDocument()
    expect(localStorage.getItem('twinkle:scenarios:Bracket line')).toBe('[]')
  })

  it('are still there when the page is opened again', async () => {
    const first = render(<App />)
    await saveScenario('Faster painting', ...PAINTING_CYCLE, '40')
    first.unmount()

    render(<App />)

    expect(rankedNames()).toEqual(['Faster painting', 'Baseline'])
  })
})
