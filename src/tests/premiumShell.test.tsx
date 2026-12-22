import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../app/App'

describe('app without Premium settings', () => {
  beforeEach(() => window.localStorage.clear())

  it('keeps the free app working and shows Premium as coming soon', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Plano de Corte' })).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Conheça o Premium/ }))
    expect(screen.getByText(/O Premium está chegando/)).not.toBeNull()
  })

  it('asks to subscribe before pasting from Excel', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Colar do Excel/ }))
    expect(screen.getByRole('heading', { name: /Plano de Corte Premium/ })).not.toBeNull()
  })
})
