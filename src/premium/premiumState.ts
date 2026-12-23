import { createContext, useContext } from 'react'
import type { DisplayState, PayMethod, PlanId, PlanPrices, SubscriptionRecord } from '../../functions/_lib/plans'

export type { DisplayState, PayMethod, PlanId, PlanPrices, SubscriptionRecord }
export type SubscriptionStatus = 'none' | SubscriptionRecord['status']

export interface PremiumState {
  /** False when the site was built without the Supabase settings: Premium shows as "em breve". */
  configured: boolean
  loading: boolean
  email: string | null
  status: SubscriptionStatus
  /** The person's subscription as kept in Supabase (null: never subscribed). */
  subscription: SubscriptionRecord | null
  /** What Conta shows: active, payment failed, cancelling (until the paid end), ended... */
  display: DisplayState
  isPremium: boolean
  /** Prices from the server, the same ones the charge uses. */
  prices: PlanPrices
  pixPlans: readonly PlanId[]
  /** Still inside the 7 days for all the money back. */
  canRefund: boolean
  sendLoginLink: (email: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  startCheckout: (plan: PlanId) => Promise<{ error: string | null }>
  /** Monthly plan with Mercado Pago's card form on the site: sends only the card token. */
  subscribeWithCard: (cardToken: string) => Promise<{ error: string | null }>
  cancelSubscription: (refund: boolean) => Promise<{ error: string | null; refunded?: boolean }>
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

export function formatPrice(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatDate(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : ''
}
