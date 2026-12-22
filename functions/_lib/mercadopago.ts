/**
 * Pure helpers for the Mercado Pago subscription flow. They run inside
 * Cloudflare Pages Functions (Web Crypto + fetch), and the tests import them
 * directly, so nothing here touches Cloudflare-only globals.
 */

export type SubscriptionStatus = 'pending' | 'authorized' | 'paused' | 'cancelled'

export interface MercadoPagoPreapproval {
  id: string
  status: string
  external_reference?: string | null
  next_payment_date?: string | null
}

export interface SubscriptionRow {
  user_id: string
  status: SubscriptionStatus
  mp_preapproval_id: string
  next_payment_date: string | null
  updated_at: string
}

const KNOWN_STATUSES: readonly SubscriptionStatus[] = ['pending', 'authorized', 'paused', 'cancelled']

/** Turns the preapproval Mercado Pago returns into the row we keep in Supabase. Returns null when it can't be tied to a user. */
export function preapprovalToSubscriptionRow(preapproval: MercadoPagoPreapproval, now = new Date()): SubscriptionRow | null {
  const userId = preapproval.external_reference?.trim()
  if (!userId) return null
  const status = (KNOWN_STATUSES as readonly string[]).includes(preapproval.status)
    ? (preapproval.status as SubscriptionStatus)
    : 'pending'
  return {
    user_id: userId,
    status,
    mp_preapproval_id: preapproval.id,
    next_payment_date: preapproval.next_payment_date ?? null,
    updated_at: now.toISOString(),
  }
}

/** Body for POST https://api.mercadopago.com/preapproval (subscription without a plan, payer picks the card on Mercado Pago's page). */
export function buildPreapprovalRequest(input: {
  userId: string
  email: string
  priceBrl: number
  backUrl: string
}) {
  return {
    reason: 'Plano de Corte Premium',
    external_reference: input.userId,
    payer_email: input.email,
    back_url: input.backUrl,
    status: 'pending',
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: Math.round(input.priceBrl * 100) / 100,
      currency_id: 'BRL',
    },
  }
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
