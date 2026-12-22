import { createContext, useContext } from 'react'

export type SubscriptionStatus = 'none' | 'pending' | 'authorized' | 'paused' | 'cancelled'

export interface PremiumState {
  /** False when the site was built without the Supabase settings: Premium shows as "em breve". */
  configured: boolean
  loading: boolean
  email: string | null
  status: SubscriptionStatus
  isPremium: boolean
  sendLoginLink: (email: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  startCheckout: () => Promise<{ error: string | null }>
  refreshSubscription: () => Promise<void>
  /** Opens the Premium window (plans, login, subscribe). Set by the app shell. */
  openPremium: () => void
}

export const PremiumContext = createContext<PremiumState | null>(null)

export function usePremium(): PremiumState {
  const value = useContext(PremiumContext)
  if (!value) throw new Error('usePremium precisa estar dentro de <PremiumProvider>.')
  return value
}
