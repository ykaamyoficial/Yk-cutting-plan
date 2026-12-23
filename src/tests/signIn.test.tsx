import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { authErrorFromUrl, authErrorMessage, cleanAuthErrorFromUrl, fetchAuthProviders, normalizeCode } from '../premium/auth'
import { PremiumContext, type PremiumState } from '../premium/premiumState'
import { SignInPanel } from '../premium/SignInPanel'

function fakePremium(overrides: Partial<PremiumState> = {}): PremiumState {
  return {
    configured: true,
    loading: false,
    email: null,
    displayName: null,
    signInMethod: null,
    providers: { google: true, email: true },
    providersReady: true,
    authNotice: null,
    clearAuthNotice: vi.fn(),
    status: 'none',
    subscription: null,
    display: 'none',
    isPremium: false,
    prices: { monthly: 19.9, yearly: 179, yearlyRegular: 199, promoUntil: null },
    pixPlans: ['yearly'],
    canRefund: false,
    sendCode: vi.fn(async () => ({ error: null })),
    verifyCode: vi.fn(async () => ({ error: null })),
    signInWithGoogle: vi.fn(async () => ({ error: null })),
    signOut: vi.fn(async () => undefined),
    startCheckout: vi.fn(async () => ({ error: null })),
    subscribeWithCard: vi.fn(async () => ({ error: null })),
    cancelSubscription: vi.fn(async () => ({ error: null })),
    refreshSubscription: vi.fn(async () => undefined),
    openPremium: vi.fn(),
    openSignIn: vi.fn(),
    ...overrides,
  }
}

function renderPanel(state: PremiumState) {
  return render(
    <PremiumContext.Provider value={state}>
      <SignInPanel />
    </PremiumContext.Provider>,
  )
}

describe('mensagens de entrada em português', () => {
  it('explica código vencido, código errado, limite de e-mails e e-mail ainda não liberado', () => {
    expect(authErrorMessage({ code: 'otp_expired', message: 'Token has expired or is invalid' })).toMatch(/venceu ou já foi usado/)
    expect(authErrorMessage({ code: 'invalid_credentials', message: 'x' })).toMatch(/Código errado/)
    expect(authErrorMessage({ code: 'over_email_send_rate_limit', status: 429, message: 'email rate limit exceeded' }, true)).toMatch(/Muitos e-mails.*Google/)
    expect(authErrorMessage({ code: 'email_address_not_authorized', message: 'Email address not authorized' }, true)).toMatch(/Entre com o Google/)
    expect(authErrorMessage({ code: 'email_address_not_authorized', message: 'Email address not authorized' }, false)).toMatch(/abre em breve/)
    expect(authErrorMessage(null)).toBeNull()
  })

  it('reconhece o link vencido que volta no endereço e limpa o endereço', () => {
    const href = 'https://site.dev/?x=1#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
    expect(authErrorFromUrl(href)).toMatch(/venceu ou já foi usado/)
    expect(cleanAuthErrorFromUrl(href)).toBe('/?x=1#conta')
    expect(authErrorFromUrl('https://site.dev/?error=access_denied#cortes')).toMatch(/cancelada/)
    expect(cleanAuthErrorFromUrl('https://site.dev/?error=access_denied&error_description=x#cortes')).toBe('/#cortes')
    expect(authErrorFromUrl('https://site.dev/#cortes')).toBeNull()
  })

  it('aceita só números no código', () => {
    expect(normalizeCode(' 12 34-56 ')).toBe('123456')
    expect(normalizeCode('1234567890')).toBe('12345678')
  })

  it('mostra o Google só quando ele está ligado no Supabase, e o e-mail pode ser escondido', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ external: { google: false, email: true } })))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchAuthProviders('https://x.supabase.co/', 'pub', false)).toEqual({ google: false, email: true })
    expect(fetchMock).toHaveBeenCalledWith('https://x.supabase.co/auth/v1/settings', { headers: { apikey: 'pub' } })
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ external: { google: true, email: true } })))
    expect(await fetchAuthProviders('https://x.supabase.co', 'pub', true)).toEqual({ google: true, email: false })
    vi.unstubAllGlobals()
  })
})

describe('tela de entrar', () => {
  afterEach(() => vi.useRealTimers())

  it('põe o Google primeiro e entra com o código do e-mail', async () => {
    const state = fakePremium()
    renderPanel(state)
    const buttons = screen.getAllByRole('button')
    expect(buttons[0]?.textContent).toMatch(/Continuar com o Google/)

    fireEvent.change(screen.getByLabelText('Seu e-mail'), { target: { value: ' Ana@Marcenaria.com ' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Receber código/ }))
    })
    expect(state.sendCode).toHaveBeenCalledWith('ana@marcenaria.com')
    expect(screen.getByText(/Mandei um código para/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Mandar de novo em 60 s/ })).toHaveProperty('disabled', true)

    fireEvent.change(screen.getByLabelText('Código do e-mail'), { target: { value: '123 456' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Entrar$/ }))
    })
    expect(state.verifyCode).toHaveBeenCalledWith('ana@marcenaria.com', '123456')
  })

  it('mostra o erro do código errado e deixa pedir outro depois de 1 minuto', async () => {
    vi.useFakeTimers()
    const state = fakePremium({ verifyCode: vi.fn(async () => ({ error: 'Código errado. Confira os números no e-mail mais recente e digite de novo.' })) })
    renderPanel(state)
    fireEvent.change(screen.getByLabelText('Seu e-mail'), { target: { value: 'ana@marcenaria.com' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Receber código/ }))
    })
    fireEvent.change(screen.getByLabelText('Código do e-mail'), { target: { value: '000000' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Entrar$/ }))
    })
    expect(screen.getByText(/Código errado/)).toBeTruthy()
    for (let i = 0; i < 60; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000)
      })
    }
    const again = screen.getByRole('button', { name: /Mandar outro código/ })
    expect(again).toHaveProperty('disabled', false)
    await act(async () => {
      fireEvent.click(again)
    })
    expect(state.sendCode).toHaveBeenCalledTimes(2)
  })

  it('esconde o que não está ligado', () => {
    const view = renderPanel(fakePremium({ providers: { google: false, email: true } }))
    expect(screen.queryByText(/Google/)).toBeNull()
    view.unmount()
    renderPanel(fakePremium({ providers: { google: false, email: false } }))
    expect(screen.getByText(/As contas abrem em breve/)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('mostra o aviso do link vencido acima das opções', () => {
    renderPanel(fakePremium({ authNotice: 'Esse link do e-mail venceu ou já foi usado. Peça um código novo para entrar.' }))
    expect(screen.getByText(/link do e-mail venceu/)).toBeTruthy()
  })
})
