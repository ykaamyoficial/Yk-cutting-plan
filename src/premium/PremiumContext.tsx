import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { PremiumContext, type PremiumState, type SubscriptionStatus } from './premiumState'
import { isPremiumConfigured, supabase } from './supabaseClient'

export function PremiumProvider({ children, onOpenPremium }: { children: ReactNode; onOpenPremium: () => void }) {
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<SubscriptionStatus>('none')
  const [loading, setLoading] = useState(isPremiumConfigured)

  const refreshSubscription = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.auth.getSession()
    const userId = data.session?.user.id
    if (!userId) {
      setStatus('none')
      return
    }
    const { data: row } = await supabase.from('subscriptions').select('status').eq('user_id', userId).maybeSingle()
    setStatus((row?.status as SubscriptionStatus | undefined) ?? 'none')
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
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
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
      status,
      isPremium: status === 'authorized',
      async sendLoginLink(email) {
        if (!supabase) return { error: 'O Premium ainda não está disponível.' }
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: window.location.origin + window.location.pathname },
        })
        return { error: error ? 'Não consegui enviar o link. Confira o e-mail e tente de novo.' : null }
      },
      async signOut() {
        await supabase?.auth.signOut()
        setStatus('none')
      },
      async startCheckout() {
        if (!supabase) return { error: 'O Premium ainda não está disponível.' }
        const { data } = await supabase.auth.getSession()
        const token = data.session?.access_token
        if (!token) return { error: 'Entre na sua conta para assinar.' }
        try {
          const response = await fetch('/api/checkout', {
            method: 'POST',
            headers: { authorization: `Bearer ${token}` },
          })
          const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string }
          if (!response.ok || !body.url) return { error: body.error ?? 'Não foi possível abrir o pagamento agora.' }
          window.location.assign(body.url)
          return { error: null }
        } catch {
          return { error: 'Sem conexão com o servidor. Tente de novo.' }
        }
      },
      refreshSubscription,
      openPremium: onOpenPremium,
    }),
    [loading, session, status, refreshSubscription, onOpenPremium],
  )

  return <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>
}
