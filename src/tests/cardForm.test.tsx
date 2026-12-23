import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../premium/config', () => ({ IS_PREVIEW: false, MP_PUBLIC_KEY: 'TEST-public-key' }))

describe('formulário de cartão do Mercado Pago', () => {
  afterEach(() => {
    delete (window as unknown as { MercadoPago?: unknown }).MercadoPago
  })

  it('abre o formulário seguro do Mercado Pago com o preço e sem parcelas, e manda só o código do cartão', async () => {
    const created: { settings?: { initialization: { amount: number }; customization: { paymentMethods: { maxInstallments: number } }; callbacks: { onSubmit: (data: unknown) => Promise<void> } } } = {}
    const unmount = vi.fn()
    ;(window as unknown as { MercadoPago: unknown }).MercadoPago = class {
      constructor(key: string) {
        expect(key).toBe('TEST-public-key')
      }
      bricks() {
        return {
          create: async (_name: string, _container: string, settings: typeof created.settings) => {
            created.settings = settings
            return { unmount }
          },
        }
      }
    }
    const { CardForm } = await import('../premium/CardForm')
    const onToken = vi.fn(async () => null)
    const view = render(<CardForm amount={19.9} onToken={onToken} />)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(created.settings?.initialization.amount).toBe(19.9)
    expect(created.settings?.customization.paymentMethods.maxInstallments).toBe(1)
    await act(async () => {
      await created.settings?.callbacks.onSubmit({ token: 'tok_123456789', payer: { email: 'x@y.z' }, card_number: 'nunca' })
    })
    expect(onToken).toHaveBeenCalledWith('tok_123456789')
    expect(screen.getByText(/não vê nem guarda o número do cartão/)).toBeTruthy()
    view.unmount()
    expect(unmount).toHaveBeenCalled()
  })

  it('cartão recusado: mostra a mensagem e devolve o erro ao formulário', async () => {
    let submit: ((data: unknown) => Promise<void>) | undefined
    ;(window as unknown as { MercadoPago: unknown }).MercadoPago = class {
      bricks() {
        return {
          create: async (_n: string, _c: string, settings: { callbacks: { onSubmit: (data: unknown) => Promise<void> } }) => {
            submit = settings.callbacks.onSubmit
            return { unmount: () => undefined }
          },
        }
      }
    }
    const { CardForm } = await import('../premium/CardForm')
    render(<CardForm amount={19.9} onToken={async () => 'O cartão foi recusado.'} />)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    await act(async () => {
      await expect(submit?.({ token: 'tok_123456789' })).rejects.toThrow()
    })
    expect(screen.getByText('O cartão foi recusado.')).toBeTruthy()
  })
})
