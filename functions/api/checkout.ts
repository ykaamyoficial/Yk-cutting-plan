import { authUser, getSubscription, json, missingSettings, upsertSubscription, type PagesContext } from '../_lib/env'
import { buildOncePreference, buildPreapprovalRequest } from '../_lib/mercadopago'
import { isActive, isPlanId, PLAN_MODE, pricesFromSettings } from '../_lib/plans'

/**
 * POST /api/checkout  { plan: "monthly" | "yearly", cardToken?: string }
 * The signed-in person asks for Premium. Monthly: a card subscription that renews by itself.
 * Yearly: one payment, by card or Pix, that does not renew. We create it at Mercado Pago, at the
 * price the server holds for today (never one the page sends), and return Mercado Pago's page.
 * Nothing is charged until they confirm there. For the monthly plan the site can instead send the
 * token from Mercado Pago's card form: then the subscription starts here and the first charge runs now.
 */
export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const missing = missingSettings(env, ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'MP_ACCESS_TOKEN', 'APP_URL'])
  if (missing.length > 0) return json({ error: 'A assinatura ainda não foi configurada no servidor.', missing }, 503)

  const user = await authUser(env, request)
  if (!user) return json({ error: 'Entre na sua conta para assinar.' }, 401)

  const body = (await request.json().catch(() => ({}))) as { plan?: unknown; cardToken?: unknown }
  const plan = body.plan === undefined ? 'monthly' : body.plan
  if (!isPlanId(plan)) return json({ error: 'Plano inválido.' }, 400)
  const cardToken = body.cardToken === undefined ? undefined : body.cardToken
  if (cardToken !== undefined && (typeof cardToken !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(cardToken) || PLAN_MODE[plan] !== 'subscription')) {
    return json({ error: 'Cartão inválido. Tente de novo.' }, 400)
  }

  const now = new Date()
  const current = await getSubscription(env, user.id)
  if (plan === 'monthly' && current?.plan === 'monthly' && current.status === 'authorized' && isActive(current, now)) {
    return json({ error: 'Você já tem a assinatura mensal. Veja em Conta.' }, 409)
  }

  const price = pricesFromSettings(env)[plan]
  // Test credentials only take Mercado Pago test buyers. MP_TEST_PAYER_EMAIL exists only in the Preview
  // environment (test keys); in Production it is never set, so the person's own e-mail is used.
  const payerEmail = env.MP_TEST_PAYER_EMAIL?.trim() || user.email
  const appUrl = env.APP_URL.replace(/\/$/, '')
  const mpHeaders = { authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, 'content-type': 'application/json', 'x-idempotency-key': crypto.randomUUID() }

  if (PLAN_MODE[plan] === 'once') {
    const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: mpHeaders,
      body: JSON.stringify(buildOncePreference({ userId: user.id, email: payerEmail, plan, priceBrl: price, appUrl })),
    })
    if (!response.ok) {
      console.error('Mercado Pago recusou o pagamento', response.status, await response.text())
      return json({ error: 'Não foi possível abrir o pagamento agora. Tente de novo em instantes.' }, 502)
    }
    const preference = (await response.json()) as { init_point?: string }
    if (!preference.init_point) return json({ error: 'O Mercado Pago não devolveu a página de pagamento.' }, 502)
    if (!current) await upsertSubscription(env, { user_id: user.id, status: 'pending', plan, updated_at: now.toISOString() })
    return json({ url: preference.init_point })
  }

  const response = await fetch('https://api.mercadopago.com/preapproval', {
    method: 'POST',
    headers: mpHeaders,
    body: JSON.stringify(
      buildPreapprovalRequest({ userId: user.id, email: payerEmail, plan, priceBrl: price, backUrl: `${appUrl}/?premium=voltou`, cardToken }),
    ),
  })
  if (!response.ok) {
    const detail = await response.text()
    console.error('Mercado Pago recusou a assinatura', response.status, detail)
    if (cardToken && response.status >= 400 && response.status < 500) {
      return json({ error: 'O cartão foi recusado. Confira os dados ou use outro cartão.' }, 402)
    }
    return json({ error: 'Não foi possível abrir o pagamento agora. Tente de novo em instantes.' }, 502)
  }
  const preapproval = (await response.json()) as { id: string; init_point?: string; status?: string }
  if (!cardToken && !preapproval.init_point) return json({ error: 'O Mercado Pago não devolveu a página de pagamento.' }, 502)

  // Keeps any Premium already paid (e.g. a Pix year): only the subscription id and plan change.
  await upsertSubscription(env, {
    user_id: user.id,
    status: current && isActive(current, now) ? current.status : 'pending',
    plan,
    method: current && isActive(current, now) ? current.method : 'card',
    mp_preapproval_id: preapproval.id,
    updated_at: now.toISOString(),
  })
  // Card form: Premium opens when Mercado Pago's notice of the first charge arrives (usually seconds).
  if (cardToken) return json({ ok: true, status: preapproval.status ?? 'authorized' })
  return json({ url: preapproval.init_point })
}
