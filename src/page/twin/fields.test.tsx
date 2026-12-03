import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { NumberField } from './fields.tsx'

function field() {
  return screen.getByRole('spinbutton', { name: 'Shifts' })
}

function renderField(onChange = vi.fn()) {
  render(<NumberField label="Shifts" value={5} min={1} max={100} onChange={onChange} />)
  return onChange
}

describe('NumberField', () => {
  it('reports what was typed once it is entered', async () => {
    const onChange = renderField()
    await userEvent.clear(field())
    await userEvent.type(field(), '25')
    expect(onChange).not.toHaveBeenCalled()

    await userEvent.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith(25)
  })

  it('reports what was typed once the typing has stopped for a moment', async () => {
    const onChange = renderField()
    await userEvent.clear(field())
    await userEvent.type(field(), '25')

    await waitFor(() => expect(onChange).toHaveBeenCalledExactlyOnceWith(25), { timeout: 2000 })
  })

  it('reports what was typed once the field is left', async () => {
    const onChange = renderField()
    await userEvent.clear(field())
    await userEvent.type(field(), '7')
    await userEvent.tab()
    expect(onChange).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('reports a step with the arrows at once', () => {
    const onChange = renderField()
    fireEvent.change(field(), { target: { value: '6' } })
    expect(onChange).toHaveBeenCalledExactlyOnceWith(6)
  })

  it('reports nothing beyond its bounds, marks the value, and goes back to the last good one when left', async () => {
    const onChange = renderField()
    await userEvent.clear(field())
    await userEvent.type(field(), '250')
    expect(field()).toHaveAttribute('aria-invalid', 'true')

    await userEvent.tab()

    expect(onChange).not.toHaveBeenCalled()
    expect(field()).toHaveValue(5)
    expect(field()).toHaveAttribute('aria-invalid', 'false')
  })

  it('reports no fraction where a whole number is asked for', async () => {
    const onChange = renderField()
    await userEvent.clear(field())
    await userEvent.type(field(), '2.5{Enter}')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not report the value it already has', async () => {
    const onChange = renderField()
    await userEvent.click(field())
    await userEvent.tab()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows a value that changes from outside', async () => {
    function Resettable() {
      const [value, setValue] = useState(5)
      return (
        <>
          <NumberField label="Shifts" value={value} min={1} onChange={setValue} />
          <button onClick={() => setValue(9)}>Nine</button>
        </>
      )
    }
    render(<Resettable />)
    await userEvent.click(screen.getByRole('button', { name: 'Nine' }))
    expect(field()).toHaveValue(9)
  })
})
