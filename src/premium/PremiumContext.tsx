import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { canRefund, DEFAULT_PRICES, displayState, isActive, PIX_PLANS, type PlanId, type PlanPrices, type SubscriptionRecord } from '../../functions/_lib/plans'
import { authErrorFromUrl, authErrorMessage, cleanAuthErrorFromUrl, fetchAuthProviders, NO_PROVIDERS, signInMethod, type AuthProviders } from './auth'
import { PremiumContext, type PremiumState } from './premiumState'
import { EMAIL_SIGN_IN_HIDDEN, isPremiumConfigured, supabase, SUPABASE_PUBLIC_KEY, SUPABASE_URL } from './supabaseClient'

/** The page the person was on before leaving for Google, to come back to it. */
const RETURN_KEY = 'plano-de-corte:voltar-apos-entrar'

function siteAddress(): string {
  return window.location.origin + window.location.pathname
}

async function postWithSession(path: string, body: unknown): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  if (!supabase) return { ok: false, body: { error: 'O Premium ainda não está disponível.' } }
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return { ok: false, body: { error: 'Entre na sua conta.' } }
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { ok: response.ok, body: (await response.json().catch(() => ({}))) as Record<string, unknown> }
  } catch {
    return { ok: false, body: { error: 'Sem conexão com o servidor. Tente de novo.' } }
  }
}

export function PremiumProvider({ children, onOpenPremium, onOpenSignIn }: { children: ReactNode; onOpenPremium: () => void; onOpenSignIn?: () => void }) {
  const [session, setSession] = useState<Session | null>(null)
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null)
  const [loading, setLoading] = useState(isPremiumConfigured)
  const [prices, setPrices] = useState<PlanPrices>(DEFAULT_PRICES)
  const [pixPlans, setPixPlans] = useState<readonly PlanId[]>(PIX_PLANS)
  const [providers, setProviders] = useState<AuthProviders | null>(null)
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  // Access ends by the clock (no notice comes when a paid month runs out), so look again every minute.
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!isPremiumConfigured || !SUPABASE_URL || !SUPABASE_PUBLIC_KEY) return
    void fetchAuthProviders(SUPABASE_URL, SUPABASE_PUBLIC_KEY, EMAIL_SIGN_IN_HIDDEN).then(setProviders)
    // An expired or used link, or Google cancelled, comes back as error=... in the address.
    const notice = authErrorFromUrl(window.location.href)
    if (notice) {
      setAuthNotice(notice)
      window.history.replaceState(null, '', cleanAuthErrorFromUrl(window.location.href))
      ;(onOpenSignIn ?? onOpenPremium)()
    }
  }, [onOpenPremium, onOpenSignIn])

  useEffect(() => {
    if (!isPremiumConfigured) return
    fetch('/api/plans')
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { prices?: PlanPrices; pixPlans?: PlanId[] } | null) => {
        if (body?.prices) setPrices(body.prices)
        if (body?.pixPlans) setPixPlans(body.pixPlans)
      })
      .catch(() => undefined)
  }, [])

  const refreshSubscription = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.auth.getSession()
    const userId = data.session?.user.id
    if (!userId) {
      setSubscription(null)
      return
    }
    const { data: row } = await supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle()
    setSubscription((row as SubscriptionRecord | null) ?? null)
    setNow(new Date())
  }, [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      await refreshSubscription()
      if (active) setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      if (event === 'SIGNED_IN') {
        const back = window.sessionStorage.getItem(RETURN_KEY)
        window.sessionStorage.removeItem(RETURN_KEY)
        if (back && back !== window.location.hash) window.location.hash = back
      }
      void refreshSubscription()
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [refreshSubscription])

  const value = useMemo<PremiumState>(
    () => ({
      configured: isPremiumConfigured,
      loading,
      email: session?.user.email ?? null,
      displayName: (session?.user.user_metadata?.full_name as string | undefined) ?? (session?.user.user_metadata?.name as string | undefined) ?? null,
      signInMethod: session ? signInMethod(session.user.app_metadata?.provider as string | undefined) : null,
      providers: providers ?? NO_PROVIDERS,
      providersReady: providers !== null,
      authNotice,
      clearAuthNotice: () => setAuthNotice(null),
      status: subscription?.status ?? 'none',
      subscription,
      display: displayState(subscription, now),
      isPremium: isActive(subscription, now),
      prices,
      pixPlans,
      canRefund: canRefund(subscription, now),
      async sendCode(email) {
        if (!supabase) return { error: 'O Premium ainda não está disponível.' }
        const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: siteAddress() } })
        return { error: authErrorMessage(error, providers?.google ?? false) }
      },
      async verifyCode(email, code) {
        if (!supabase) return { error: 'O Premium ainda não está disponível.' }
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' })
        if (!error) setAuthNotice(null)
        return { error: authErrorMessage(error, providers?.google ?? false) }
      },
      async signInWithGoogle() {
        if (!supabase) return { error: 'O Premium ainda não está disponível.' }
        window.sessionStorage.setItem(RETURN_KEY, window.location.hash || '#inicio')
        const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: siteAddress() } })
        return { error: authErrorMessage(error, false) }
      },
      async signOut() {
        await supabase?.auth.signOut()
        setSubscription(null)
      },
      async startCheckout(plan) {
        const result = await postWithSession('/api/checkout', { plan })
        const url = typeof result.body.url === 'string' ? result.body.url : null
        if (!result.ok || !url) return { error: typeof result.body.error === 'string' ? result.body.error : 'Não foi possível abrir o pagamento agora.' }
        window.location.assign(url)
        return { error: null }
      },
      async subscribeWithCard(cardToken) {
        const result = await postWithSession('/api/checkout', { plan: 'monthly', cardToken })
        if (!result.ok) return { error: typeof result.body.error === 'string' ? result.body.error : 'O cartão não passou. Tente de novo.' }
        // Premium opens when Mercado Pago confirms the first charge: look again a few times.
        for (const wait of [2000, 4000, 8000, 15000]) {
          await new Promise((resolve) => window.setTimeout(resolve, wait))
          await refreshSubscription()
        }
        return { error: null }
      },
      async cancelSubscription(refund) {
        const result = await postWithSession('/api/subscription/cancel', { refund })
        await refreshSubscription()
        if (!result.ok) return { error: typeof result.body.error === 'string' ? result.body.error : 'Não consegui cancelar agora.' }
        return { error: null, refunded: result.body.refunded === true }
      },
      refreshSubscription,
      openPremium: onOpenPremium,
      openSignIn: onOpenSignIn ?? onOpenPremium,
    }),
    [loading, session, subscription, now, prices, pixPlans, providers, authNotice, refreshSubscription, onOpenPremium, onOpenSignIn],
  )

  return <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>
}
