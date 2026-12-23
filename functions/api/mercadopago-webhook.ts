import { getSubscription, json, missingSettings, recordPaymentOnce, upsertSubscription, type Env, type PagesContext } from '../_lib/env'
import {
  isValidWebhookSignature,
  paymentMethodOf,
  type MercadoPagoAuthorizedPayment,
  type MercadoPagoPayment,
  type MercadoPagoPreapproval,
} from '../_lib/mercadopago'
import {
  applyApprovedPayment,
  applyPreapprovalStatus,
  applyRejectedPayment,
  parseReference,
  pricesFromSettings,
  type PayMode,
  type PlanId,
} from '../_lib/plans'

/**
 * POST /api/mercadopago-webhook
 * Mercado Pago calls this when the monthly subscription, one of its charges or a one-time (yearly) payment changes.
 * Every notice must carry a valid signature, and we never trust its body: we read the item back
 * from Mercado Pago with our own token. Each payment counts once, however many times it is announced.
 */
export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const missing = missingSettings(env, ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET'])
  if (missing.length > 0) return json({ error: 'not configured', missing }, 503)

  const url = new URL(request.url)
  const body = (await request.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string | number } }
  const type = body.type ?? body.topic ?? url.searchParams.get('type') ?? url.searchParams.get('topic')
  const rawId = url.searchParams.get('data.id') ?? body.data?.id ?? url.searchParams.get('id')
  const dataId = rawId === null || rawId === undefined ? '' : String(rawId)
  if (!type || !dataId) return json({ ignored: true })

  const valid = await isValidWebhookSignature({
    secret: env.MP_WEBHOOK_SECRET as string,
    signatureHeader: request.headers.get('x-signature'),
    requestId: request.headers.get('x-request-id'),
    dataId,
  })
  if (!valid) return json({ error: 'invalid signature' }, 401)

  try {
    if (type === 'subscription_preapproval') return json(await handlePreapproval(env, dataId))
    if (type === 'subscription_authorized_payment') return json(await handleAuthorizedPayment(env, dataId))
    if (type === 'payment') return json(await handlePayment(env, dataId))
    return json({ ignored: true })
  } catch (error) {
    // A 500 makes Mercado Pago send the notice again later.
    console.error('webhook falhou', error)
    return json({ error: 'temporary failure' }, 500)
  }
}

async function mp<T>(env: Env, path: string): Promise<T | null> {
  const response = await fetch(`https://api.mercadopago.com${path}`, { headers: { authorization: `Bearer ${env.MP_ACCESS_TOKEN}` } })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Mercado Pago ${path} ${response.status}`)
  return (await response.json()) as T
}

async function handlePreapproval(env: Env, id: string) {
  const preapproval = await mp<MercadoPagoPreapproval>(env, `/preapproval/${encodeURIComponent(id)}`)
  const reference = parseReference(preapproval?.external_reference)
  if (!preapproval || !reference || reference.mode !== 'subscription') return { ignored: true }
  const now = new Date()
  const current = await getSubscription(env, reference.userId)
  const row = applyPreapprovalStatus(current, preapproval, reference, now)
  const saved = await upsertSubscription(env, { ...row })
  if (!saved.ok) throw new Error('could not save subscription')
  return { ok: true, status: row.status }
}

async function handleAuthorizedPayment(env: Env, id: string) {
  const charge = await mp<MercadoPagoAuthorizedPayment>(env, `/authorized_payments/${encodeURIComponent(id)}`)
  if (!charge?.preapproval_id) return { ignored: true }
  const preapproval = await mp<MercadoPagoPreapproval>(env, `/preapproval/${encodeURIComponent(charge.preapproval_id)}`)
  const reference = parseReference(preapproval?.external_reference)
  if (!preapproval || !reference || reference.mode !== 'subscription') return { ignored: true }
  const paymentId = charge.payment?.id
  if (paymentId === null || paymentId === undefined) return { ignored: true, reason: 'no payment yet' }
  const payment = await mp<MercadoPagoPayment>(env, `/v1/payments/${encodeURIComponent(String(paymentId))}`)
  if (!payment) return { ignored: true }
  return applyPayment(env, payment, reference.userId, reference.plan, 'subscription')
}

async function handlePayment(env: Env, id: string) {
  const payment = await mp<MercadoPagoPayment>(env, `/v1/payments/${encodeURIComponent(id)}`)
  const reference = parseReference(payment?.external_reference)
  // Monthly charges also arrive here, but they are handled through their subscription notice.
  if (!payment || !reference || reference.mode !== 'once') return { ignored: true }
  return applyPayment(env, payment, reference.userId, reference.plan, 'once')
}

async function applyPayment(env: Env, payment: MercadoPagoPayment, userId: string, plan: PlanId, mode: PayMode) {
  const now = new Date()
  const paymentId = String(payment.id)
  const method = paymentMethodOf(payment)
  if (payment.status === 'rejected' || payment.status === 'cancelled') {
    if (mode === 'subscription') {
      const current = await getSubscription(env, userId)
      await upsertSubscription(env, { ...applyRejectedPayment(current, userId, paymentId, now) })
    }
    return { ok: true, status: payment.status }
  }
  if (payment.status !== 'approved') return { ok: true, status: payment.status }

  // Monthly charges keep the price set when the person subscribed, so only one-time payments are compared
  // with today's price (half of it, so a price change or the promotion ending between opening the page
  // and paying doesn't lock anyone out).
  const expected = mode === 'once' ? pricesFromSettings(env, now)[plan] / 2 : 0.01
  if ((payment.currency_id && payment.currency_id !== 'BRL') || payment.transaction_amount < expected) {
    console.error('pagamento com valor diferente do preço', paymentId, payment.transaction_amount, expected)
    return { ignored: true, reason: 'amount' }
  }

  const paidAt = new Date(payment.date_approved ?? payment.date_created ?? now.toISOString())
  const isNew = await recordPaymentOnce(env, {
    payment_id: paymentId,
    user_id: userId,
    kind: method,
    plan,
    amount: payment.transaction_amount,
    status: payment.status,
    paid_at: paidAt.toISOString(),
  })
  if (!isNew) return { ok: true, duplicate: true }

  const current = await getSubscription(env, userId)
  const row = applyApprovedPayment(current, { paymentId, plan, method, mode, amount: payment.transaction_amount, paidAt }, userId, now)
  const saved = await upsertSubscription(env, { ...row })
  if (!saved.ok) throw new Error('could not save subscription')
  return { ok: true, accessUntil: row.access_until }
}
