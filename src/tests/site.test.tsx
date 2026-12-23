import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../app/App'
import { routeFromHash } from '../app/navigation'
import { upsertLocalOrder, type LocalSavedOrder } from '../orders/localOrders'
import { createBackup, parseBackup } from '../settings/backup'
import { normalizeSettings } from '../settings/settings'
import { upsertMaterial } from '../materials/materials'

function goTo(label: string) {
  const nav = screen.getAllByRole('navigation', { name: 'Seções do site' })[0]!
  fireEvent.click(within(nav).getByRole('link', { name: label }))
}

describe('site navigation', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.location.hash = ''
  })

  it('reads the page from the address', () => {
    expect(routeFromHash('#ordens')).toBe('ordens')
    expect(routeFromHash('#/ordens')).toBe('ordens')
    expect(routeFromHash('#/conta?x=1')).toBe('conta')
    expect(routeFromHash('#/nada')).toBe('inicio')
    expect(routeFromHash('')).toBe('inicio')
  })

  it('opens each tab', () => {
    render(<App />)
    goTo('Cortes')
    expect(screen.getByRole('heading', { name: 'Cortes', level: 1 })).not.toBeNull()
    goTo('Ordens')
    expect(screen.getByRole('heading', { name: 'Ordens', level: 1 })).not.toBeNull()
    goTo('Materiais')
    expect(screen.getByRole('heading', { name: 'Seus materiais' })).not.toBeNull()
    goTo('Conta')
    expect(screen.getByRole('heading', { name: 'Medidas padrão' })).not.toBeNull()
  })

  it('starts a sheet plan from the home page', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Cortar chapas/ }))
    expect(screen.getByRole('tab', { name: 'Chapas', selected: true })).not.toBeNull()
  })

  it('saves the order and opens it again from Ordens', () => {
    render(<App />)
    goTo('Cortes')
    fireEvent.change(screen.getByLabelText('Nome da ordem'), { target: { value: 'Portão 3' } })
    fireEvent.click(screen.getByRole('button', { name: /Salvar ordem/ }))
    expect(screen.getByText(/"Portão 3" foi salva em Ordens/)).not.toBeNull()

    goTo('Ordens')
    expect(screen.getByText('Portão 3')).not.toBeNull()
    fireEvent.click(screen.getByText('Portão 3'))
    expect(screen.getByRole('heading', { name: 'Cortes', level: 1 })).not.toBeNull()
  })

  it('uses the default measures from Conta in new plans', () => {
    render(<App />)
    goTo('Conta')
    fireEvent.change(screen.getByLabelText('Comprimento da barra'), { target: { value: '6000' } })
    goTo('Cortes')
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Adicionar outro plano de barras/ }))
    })
    const lengthInputs = screen.getAllByLabelText(/Comprimento da barra/) as HTMLInputElement[]
    expect(lengthInputs.at(-1)?.value).toBe('6000')
  })
})

describe('free materials library', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.location.hash = ''
  })

  it('saves a material on the device and offers it in a bar plan', () => {
    render(<App />)
    goTo('Materiais')
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Metalon 20x20' } })
    fireEvent.change(screen.getByLabelText('Comprimento da barra'), { target: { value: '6000' } })
    fireEvent.click(screen.getByRole('button', { name: /Salvar material/ }))
    expect(screen.getByText('Barra de 6000 mm')).not.toBeNull()

    goTo('Cortes')
    const picker = screen.getByLabelText('Usar um material salvo') as HTMLSelectElement
    const option = within(picker).getByRole('option', { name: 'Metalon 20x20' }) as HTMLOptionElement
    fireEvent.change(picker, { target: { value: option.value } })
    const lengthInput = screen.getAllByLabelText(/Comprimento da barra/)[0] as HTMLInputElement
    expect(lengthInput.value).toBe('6000')
  })
})

describe('saved orders and settings', () => {
  const emptyOrder = { id: 'o', name: '', plans: [] }

  it('replaces an order with the same name and keeps the newest first', () => {
    let list: LocalSavedOrder[] = []
    list = upsertLocalOrder(list, { name: 'A', linear: emptyOrder, sheet: emptyOrder }, '1', new Date('2026-01-01'))
    list = upsertLocalOrder(list, { name: 'B', linear: emptyOrder, sheet: emptyOrder }, '2', new Date('2026-01-02'))
    list = upsertLocalOrder(list, { name: 'A', linear: emptyOrder, sheet: emptyOrder }, '3', new Date('2026-01-03'))
    expect(list.map((item) => `${item.name}:${item.id}`)).toEqual(['A:1', 'B:2'])
  })

  it('replaces a material with the same kind and name', () => {
    const base = { stock_length_mm: 6000, sheet_width_mm: null, sheet_length_mm: null, kerf_mm: 3 }
    let list = upsertMaterial([], { ...base, id: '1', kind: 'linear', name: 'Tubo' })
    list = upsertMaterial(list, { ...base, id: '2', kind: 'linear', name: 'tubo', stock_length_mm: 3000 })
    list = upsertMaterial(list, { ...base, id: '3', kind: 'sheet', name: 'Tubo' })
    expect(list.map((item) => `${item.kind}:${item.id}`)).toEqual(['linear:2', 'sheet:3'])
  })

  it('ignores bad stored settings', () => {
    const settings = normalizeSettings({ defaultKerfMm: -3, theme: 'roxo', companyName: 42 })
    expect(settings.defaultKerfMm).toBeNull()
    expect(settings.theme).toBe('auto')
    expect(settings.companyName).toBe('')
  })

  it('makes and reads back a backup', () => {
    window.localStorage.clear()
    window.localStorage.setItem('plano-de-corte:v1:order-name', JSON.stringify('Teste'))
    window.localStorage.setItem('outro-site', 'x')
    const backup = createBackup(new Date('2026-12-23'))
    expect(backup.data).toEqual({ 'order-name': 'Teste' })
    expect(parseBackup(JSON.stringify(backup))?.data).toEqual({ 'order-name': 'Teste' })
    expect(parseBackup('{"app":"outro"}')).toBeNull()
  })
})
