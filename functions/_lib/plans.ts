/**
 * Premium plans and the rules that decide who has Premium. Pure: the Pages Functions,
 * the site and the tests all import this file. Prices come from the server settings,
 * so Henrique changes them in Cloudflare without touching the code.
 */

export type PlanId = 'monthly' | 'yearly'
export type PayMethod = 'card' | 'pix'
export type SubscriptionStatus = 'pending' | 'authorized' | 'paused' | 'cancelled' | 'expired'

export interface PlanPrices {
  monthly: number
  /** Yearly price charged today: the promotion while it lasts, then the regular one. */
  yearly: number
  /** Regular yearly price, shown crossed out during a promotion. */
  yearlyRegular: number
  /** Last moment of the yearly promotion (ISO), or null when there is none. */
  promoUntil: string | null
}

export const DEFAULT_PRICES: PlanPrices = { monthly: 19.9, yearly: 199, yearlyRegular: 199, promoUntil: null }
/** Days of Premium kept after a card charge is due, while Mercado Pago retries it. */
export const CARD_GRACE_DAYS = 3
/** Days the law gives to give up an online purchase with all the money back (CDC art. 49). */
export const REFUND_WINDOW_DAYS = 7
/** Pix works only for one-time payments, so only on the yearly plan. */
export const PIX_PLANS: readonly PlanId[] = ['yearly']
/**
 * How each plan is paid. Monthly: card subscription that renews by itself. Yearly: paid once
 * (card or Pix on Mercado Pago's page) and does not renew; the person pays again to continue.
 */
export type PayMode = 'subscription' | 'once'
export const PLAN_MODE: Record<PlanId, PayMode> = { monthly: 'subscription', yearly: 'once' }

const DAY_MS = 24 * 60 * 60 * 1000

function positivePrice(raw: string | undefined, fallback: number | null): number | null {
  const value = Number(String(raw ?? '').replace(',', '.'))
  return raw !== undefined && raw !== '' && Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : fallback
}

export interface PriceSettings {
  PREMIUM_PRICE_MONTHLY_BRL?: string
  /** Older name of the monthly price. */
  PREMIUM_PRICE_BRL?: string
  PREMIUM_PRICE_YEARLY_BRL?: string
  /** Promotional yearly price, e.g. "179". Only used together with PREMIUM_PROMO_UNTIL. */
  PREMIUM_PROMO_YEARLY_BRL?: string
  /** Last day of the promotion, e.g. "2027-01-31" (ends at 23:59:59 in Brasília) or a full ISO time. */
  PREMIUM_PROMO_UNTIL?: string
}

/** End of the promotion as a moment: a bare date runs to the end of that day in Brasília (UTC−3). */
export function promoEnd(raw: string | undefined): Date | null {
  const value = raw?.trim()
  if (!value) return null
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T23:59:59-03:00`) : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Prices for today. The server charges these; the site only shows them. The promotion ends by itself. */
export function pricesFromSettings(env: PriceSettings, now = new Date()): PlanPrices {
  const monthly = positivePrice(env.PREMIUM_PRICE_MONTHLY_BRL ?? env.PREMIUM_PRICE_BRL, DEFAULT_PRICES.monthly) as number
  const yearlyRegular = positivePrice(env.PREMIUM_PRICE_YEARLY_BRL, DEFAULT_PRICES.yearlyRegular) as number
  const promo = positivePrice(env.PREMIUM_PROMO_YEARLY_BRL, null)
  const end = promoEnd(env.PREMIUM_PROMO_UNTIL)
  const promoOn = promo !== null && end !== null && now <= end && promo < yearlyRegular
  return { monthly, yearly: promoOn ? promo : yearlyRegular, yearlyRegular, promoUntil: promoOn ? end.toISOString() : null }
}

/** What the yearly plan saves against 12 monthly payments, in reais and percent (0 when it doesn't). */
export function yearlySaving(prices: Pick<PlanPrices, 'monthly' | 'yearly'>): { amount: number; percent: number } {
  const twelve = Math.round(prices.monthly * 12 * 100) / 100
  const amount = Math.max(0, Math.round((twelve - prices.yearly) * 100) / 100)
  return { amount, percent: twelve > 0 ? Math.round((amount / twelve) * 100) : 0 }
}

export function isPlanId(value: unknown): value is PlanId {
  return value === 'monthly' || value === 'yearly'
}

export function isPayMethod(value: unknown): value is PayMethod {
  return value === 'card' || value === 'pix'
}

export function addPeriod(from: Date, plan: PlanId): Date {
  const next = new Date(from.getTime())
  if (plan === 'monthly') next.setUTCMonth(next.getUTCMonth() + 1)
  else next.setUTCFullYear(next.getUTCFullYear() + 1)
  return next
}

/** "premium|<user>|<plan>|<mode>": ties a Mercado Pago subscription or payment to a person. Older ones hold only the user id. */
export function buildReference(userId: string, plan: PlanId): string {
  return `premium|${userId}|${plan}|${PLAN_MODE[plan]}`
}

export function parseReference(reference: string | null | undefined): { userId: string; plan: PlanId; mode: PayMode } | null {
  const value = reference?.trim()
  if (!value) return null
  const parts = value.split('|')
  if (parts.length === 1 && /^[0-9a-f-]{36}$/i.test(value)) return { userId: value, plan: 'monthly', mode: 'subscription' }
  if (parts.length !== 4 || parts[0] !== 'premium') return null
  const [, userId, plan, mode] = parts
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId) || !isPlanId(plan) || mode !== PLAN_MODE[plan]) return null
  return { userId, plan, mode }
}

/** What Supabase keeps per person (subscriptions table). */
export interface SubscriptionRecord {
  user_id: string
  status: SubscriptionStatus
  plan?: PlanId | null
  method?: PayMethod | null
  mp_preapproval_id?: string | null
  next_payment_date?: string | null
  access_until?: string | null
  first_paid_at?: string | null
  last_payment_id?: string | null
  last_payment_status?: string | null
  cancelled_at?: string | null
  refunded_at?: string | null
  updated_at?: string
}

export interface ApprovedPayment {
  paymentId: string
  plan: PlanId
  /** How it was paid (card or Pix), for the person's records. */
  method: PayMethod
  mode: PayMode
  amount: number
  paidAt: Date
}

/**
 * New access after one approved payment. Subscription charge: pays the period that starts on its day,
 * plus a few days while the next charge is retried. One-time payment: paid ahead, so it adds a year
 * to what is left. Never shortens access that was already longer.
 */
export function applyApprovedPayment(current: SubscriptionRecord | null, payment: ApprovedPayment, userId: string, now: Date): SubscriptionRecord {
  const currentUntil = current?.access_until ? new Date(current.access_until) : null
  let until: Date
  if (payment.mode === 'subscription') {
    until = new Date(addPeriod(payment.paidAt, payment.plan).getTime() + CARD_GRACE_DAYS * DAY_MS)
  } else {
    const base = currentUntil && currentUntil > payment.paidAt ? currentUntil : payment.paidAt
    until = addPeriod(base, payment.plan)
  }
  if (currentUntil && currentUntil > until) until = currentUntil
  return {
    ...(current ?? {}),
    user_id: userId,
    status: payment.mode === 'once' ? 'authorized' : current?.status === 'cancelled' ? 'cancelled' : 'authorized',
    plan: payment.plan,
    method: payment.method,
    access_until: until.toISOString(),
    first_paid_at: current?.first_paid_at ?? payment.paidAt.toISOString(),
    last_payment_id: payment.paymentId,
    last_payment_status: 'approved',
    updated_at: now.toISOString(),
  }
}

/** A charge that failed: Premium stays until access_until, and the site shows how to fix the card. */
export function applyRejectedPayment(current: SubscriptionRecord | null, userId: string, paymentId: string, now: Date): SubscriptionRecord {
  return {
    ...(current ?? { status: 'pending' as const }),
    user_id: userId,
    last_payment_id: paymentId,
    last_payment_status: 'rejected',
    updated_at: now.toISOString(),
  }
}

/** The subscription's own state at Mercado Pago. Access is decided only by payments, never by this. */
export function applyPreapprovalStatus(
  current: SubscriptionRecord | null,
  preapproval: { id: string; status: string; next_payment_date?: string | null },
  reference: { userId: string; plan: PlanId },
  now: Date,
): SubscriptionRecord {
  const known: SubscriptionStatus[] = ['pending', 'authorized', 'paused', 'cancelled']
  const status = (known as string[]).includes(preapproval.status) ? (preapproval.status as SubscriptionStatus) : 'pending'
  // A paid year still running is not undone by an old monthly subscription that ends.
  const keepYear = current?.plan === 'yearly' && current.mp_preapproval_id !== preapproval.id && isActive(current, now)
  if (keepYear) return { ...current, updated_at: now.toISOString() }
  return {
    ...(current ?? {}),
    user_id: reference.userId,
    status,
    plan: current?.plan ?? reference.plan,
    method: 'card',
    mp_preapproval_id: preapproval.id,
    next_payment_date: preapproval.next_payment_date ?? current?.next_payment_date ?? null,
    cancelled_at: status === 'cancelled' ? (current?.cancelled_at ?? now.toISOString()) : (current?.cancelled_at ?? null),
    updated_at: now.toISOString(),
  }
}

/** Premium only while access_until is ahead. Rows from before plans existed (no plan, no date) keep the old rule. */
export function isActive(record: Pick<SubscriptionRecord, 'status' | 'access_until' | 'plan'> | null, now: Date): boolean {
  if (!record) return false
  if (record.access_until) return new Date(record.access_until) > now
  return !record.plan && record.status === 'authorized'
}

/** Whether "Cancelar e receber o dinheiro de volta" is still offered. */
export function canRefund(record: SubscriptionRecord | null, now: Date): boolean {
  if (!record?.first_paid_at || record.refunded_at || !record.last_payment_id) return false
  return now.getTime() - new Date(record.first_paid_at).getTime() <= REFUND_WINDOW_DAYS * DAY_MS
}

export type DisplayState = 'none' | 'pending' | 'active' | 'payment_failed' | 'cancelling' | 'ended'

/** What the person sees in Conta. */
export function displayState(record: SubscriptionRecord | null, now: Date): DisplayState {
  if (!record) return 'none'
  const active = isActive(record, now)
  const monthly = record.plan !== 'yearly'
  if (active && monthly && (record.status === 'paused' || record.last_payment_status === 'rejected')) return 'payment_failed'
  if (active && monthly && record.status === 'cancelled') return 'cancelling'
  if (active) return 'active'
  if (record.status === 'pending' && !record.first_paid_at) return 'pending'
  return record.first_paid_at || record.status !== 'pending' ? 'ended' : 'none'
}
