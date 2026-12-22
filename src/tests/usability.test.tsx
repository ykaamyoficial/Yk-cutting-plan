import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { NumberField } from '../components/ui/NumberField'
import { useCuttingOrder } from '../features/cutting-order/useCuttingOrder'

describe('NumberField', () => {
  it('hides a required-field error until the field is touched', () => {
    render(<NumberField label="Comprimento" value={null} onChange={() => {}} error="Informe o comprimento." />)
    expect(screen.queryByText('Informe o comprimento.')).toBeNull()

    fireEvent.blur(screen.getByLabelText('Comprimento'))
    expect(screen.getByText('Informe o comprimento.')).not.toBeNull()
  })

  it('shows an error at once when the field already has a value', () => {
    render(<NumberField label="Peça" value={7000} onChange={() => {}} error="Não cabe na barra." />)
    expect(screen.getByText('Não cabe na barra.')).not.toBeNull()
  })

  it('calls onEnter when Enter is pressed', () => {
    const onEnter = vi.fn()
    render(<NumberField label="Quantidade" value={2} onChange={() => {}} onEnter={onEnter} />)
    fireEvent.keyDown(screen.getByLabelText('Quantidade'), { key: 'Enter' })
    expect(onEnter).toHaveBeenCalledTimes(1)
  })
})

describe('saving the work in the browser', () => {
  beforeEach(() => window.localStorage.clear())

  it('restores the linear order after a reload', () => {
    const first = renderHook(() => useCuttingOrder())
    const planId = first.result.current.order.plans[0]!.id
    act(() => first.result.current.setStockLength(planId, 6000))
    first.unmount()

    const second = renderHook(() => useCuttingOrder())
    expect(second.result.current.order.plans[0]?.stockLengthMm).toBe(6000)
  })

  it('starts fresh when the saved data is broken', () => {
    window.localStorage.setItem('plano-de-corte:v1:linear-order', '{"not":"an order"')
    const { result } = renderHook(() => useCuttingOrder())
    expect(result.current.order.plans).toHaveLength(1)
    expect(result.current.order.plans[0]?.stockLengthMm).toBeNull()
  })

  it('resetOrder clears every plan', () => {
    const { result } = renderHook(() => useCuttingOrder())
    act(() => {
      result.current.addPlan()
    })
    expect(result.current.order.plans).toHaveLength(2)
    act(() => result.current.resetOrder())
    expect(result.current.order.plans).toHaveLength(1)
  })
})
