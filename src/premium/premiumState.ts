import { createContext, useContext } from 'react'
import type { AuthProviders, SignInMethod } from './auth'
import type { DisplayState, PayMethod, PlanId, PlanPrices, SubscriptionRecord } from '../../functions/_lib/plans'

export type { DisplayState, PayMethod, PlanId, PlanPrices, SubscriptionRecord }
export type SubscriptionStatus = 'none' | SubscriptionRecord['status']

export interface PremiumState {
  /** False when the site was built without the Supabase settings: Premium shows as "em breve". */
  configured: boolean
  loading: boolean
  email: string | null
  /** Name from Google, when the person entered with Google. */
  displayName: string | null
  /** How the person entered (shown in Conta). */
  signInMethod: SignInMethod | null
  /** Ways to enter that are switched on; the others stay hidden. */
  providers: AuthProviders
  /** False while the ways to enter are still being read from Supabase. */
  providersReady: boolean
  /** A sign-in problem that came back in the address (expired link, cancelled Google). */
  authNotice: string | null
  clearAuthNotice: () => void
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
  /** Sends a code (6 digits) to the e-mail; it also creates the account on first use. */
  sendCode: (email: string) => Promise<{ error: string | null }>
  verifyCode: (email: string, code: string) => Promise<{ error: string | null }>
  /** Leaves for Google and comes back signed in. */
  signInWithGoogle: () => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  startCheckout: (plan: PlanId) => Promise<{ error: string | null }>
  /** Monthly plan with Mercado Pago's card form on the site: sends only the card token. */
  subscribeWithCard: (cardToken: string) => Promise<{ error: string | null }>
  cancelSubscription: (refund: boolean) => Promise<{ error: string | null; refunded?: boolean }>
  refreshSubscription: () => Promise<void>
  /** Opens the Premium window (plans, login, subscribe). Set by the app shell. */
  openPremium: () => void
  /** Opens the same window with the sign-in on top (from Conta). */
  openSignIn: () => void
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
