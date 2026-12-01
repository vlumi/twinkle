import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import App from './App.tsx'

it('shows the map of the sample line', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'twinkle' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Value stream map of Bracket line' })).toBeInTheDocument()
})
