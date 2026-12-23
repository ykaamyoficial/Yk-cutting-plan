/**
 * Pure helpers for the Mercado Pago subscription flow. They run inside
 * Cloudflare Pages Functions (Web Crypto + fetch), and the tests import them
 * directly, so nothing here touches Cloudflare-only globals.
 */
import { buildReference, type PlanId } from './plans'

export interface MercadoPagoPreapproval {
  id: string
  status: string
  external_reference?: string | null
  next_payment_date?: string | null
}

/** GET /v1/payments/{id}: the fields we trust. */
export interface MercadoPagoPayment {
  id: number | string
  status: string
  transaction_amount: number
  currency_id?: string
  date_approved?: string | null
  date_created?: string | null
  external_reference?: string | null
  payment_type_id?: string
  point_of_interaction?: { type?: string } | null
  metadata?: Record<string, unknown> | null
}

/** GET /authorized_payments/{id}: one charge of a card subscription. */
export interface MercadoPagoAuthorizedPayment {
  id: number | string
  preapproval_id: string
  status?: string
  payment?: { id?: number | string | null; status?: string | null } | null
}

const PLAN_NAME: Record<PlanId, string> = { monthly: 'mensal', yearly: 'anual' }

/**
 * Body for POST https://api.mercadopago.com/preapproval. Without a card token, the subscription stays
 * pending and the payer adds the card on Mercado Pago's page (which needs a Mercado Pago account with
 * the same e-mail). With the token from Mercado Pago's own card form on our site, it starts authorized
 * and Mercado Pago charges the card right away: the card numbers never pass through our code.
 */
export function buildPreapprovalRequest(input: { userId: string; email: string; plan: PlanId; priceBrl: number; backUrl: string; cardToken?: string }) {
  return {
    ...(input.cardToken ? { card_token_id: input.cardToken } : {}),
    reason: `Plano de Corte Premium ${PLAN_NAME[input.plan]}`,
    external_reference: buildReference(input.userId, input.plan),
    payer_email: input.email,
    back_url: input.backUrl,
    status: input.cardToken ? 'authorized' : 'pending',
    auto_recurring: {
      frequency: input.plan === 'monthly' ? 1 : 12,
      frequency_type: 'months',
      transaction_amount: Math.round(input.priceBrl * 100) / 100,
      currency_id: 'BRL',
    },
  }
}

/** Body for POST https://api.mercadopago.com/checkout/preferences: paid once (card in one go, or Pix), no renewal. */
export function buildOncePreference(input: { userId: string; email: string; plan: PlanId; priceBrl: number; appUrl: string }) {
  const back = `${input.appUrl}/?premium=voltou`
  return {
    items: [
      {
        id: `premium-${input.plan}`,
        title: `Plano de Corte Premium ${PLAN_NAME[input.plan]} (não renova sozinho)`,
        quantity: 1,
        unit_price: Math.round(input.priceBrl * 100) / 100,
        currency_id: 'BRL',
      },
    ],
    payer: { email: input.email },
    external_reference: buildReference(input.userId, input.plan),
    // Card in one payment or Pix. Boleto is left out: it takes days to clear.
    payment_methods: { excluded_payment_types: [{ id: 'ticket' }], installments: 1 },
    back_urls: { success: back, pending: back, failure: back },
    auto_return: 'approved',
    notification_url: `${input.appUrl}/api/mercadopago-webhook`,
    statement_descriptor: 'PLANO DE CORTE',
  }
}

export function isPixPayment(payment: MercadoPagoPayment): boolean {
  return payment.payment_type_id === 'bank_transfer' || payment.point_of_interaction?.type === 'PIX'
}

export function paymentMethodOf(payment: MercadoPagoPayment): 'card' | 'pix' {
  return isPixPayment(payment) ? 'pix' : 'card'
}

function parseSignatureHeader(header: string): { ts: string; v1: string } | null {
  let ts = ''
  let v1 = ''
  for (const part of header.split(',')) {
    const [key, value] = part.split('=', 2).map((piece) => piece?.trim() ?? '')
    if (key === 'ts') ts = value ?? ''
    if (key === 'v1') v1 = value ?? ''
  }
  return ts && v1 ? { ts, v1 } : null
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/**
 * Checks the x-signature header Mercado Pago sends with each webhook.
 * Manifest: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" signed with HMAC-SHA256 and the app's secret.
 */
export async function isValidWebhookSignature(input: {
  secret: string
  signatureHeader: string | null
  requestId: string | null
  dataId: string
}): Promise<boolean> {
  if (!input.signatureHeader) return false
  const parsed = parseSignatureHeader(input.signatureHeader)
  if (!parsed) return false
  let manifest = `id:${input.dataId.toLowerCase()};`
  if (input.requestId) manifest += `request-id:${input.requestId};`
  manifest += `ts:${parsed.ts};`
  const expected = await hmacSha256Hex(input.secret, manifest)
  return constantTimeEqual(expected, parsed.v1.toLowerCase())
}
