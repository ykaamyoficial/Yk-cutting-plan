import { authUser, getSubscription, json, missingSettings, upsertSubscription, type PagesContext } from '../../_lib/env'
import { canRefund } from '../../_lib/plans'

/**
 * POST /api/subscription/cancel  { refund?: boolean }
 * Stops the card subscription at Mercado Pago, so nothing more is charged. Premium stays until
 * the end of what was paid. With refund, inside the 7 days the law gives, the last payment goes
 * back in full and Premium ends now (Decreto 7.962, art. 5: the same site that sold takes the
 * withdrawal, and the card issuer is told through the refund).
 */
export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const missing = missingSettings(env, ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'MP_ACCESS_TOKEN'])
  if (missing.length > 0) return json({ error: 'A assinatura ainda não foi configurada no servidor.', missing }, 503)

  const user = await authUser(env, request)
  if (!user) return json({ error: 'Entre na sua conta.' }, 401)
  const body = (await request.json().catch(() => ({}))) as { refund?: unknown }
  const now = new Date()
  const current = await getSubscription(env, user.id)
  if (!current) return json({ error: 'Você não tem assinatura.' }, 404)

  const mpHeaders = { authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, 'content-type': 'application/json' }

  if (current.mp_preapproval_id && current.status !== 'cancelled') {
    const response = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(current.mp_preapproval_id)}`, {
      method: 'PUT',
      headers: mpHeaders,
      body: JSON.stringify({ status: 'cancelled' }),
    })
    // 400 here means it was already cancelled at Mercado Pago: that is fine.
    if (!response.ok && response.status !== 400) {
      console.error('Mercado Pago não cancelou', response.status, await response.text())
      return json({ error: 'Não consegui cancelar agora. Tente de novo em instantes.' }, 502)
    }
  }

  const patch: Record<string, unknown> = {
    user_id: user.id,
    status: 'cancelled',
    cancelled_at: current.cancelled_at ?? now.toISOString(),
    updated_at: now.toISOString(),
  }

  let refunded = false
  if (body.refund === true) {
    if (!canRefund(current, now) || !current.last_payment_id) {
      return json({ error: 'O prazo de 7 dias para receber o dinheiro de volta já passou. A assinatura foi cancelada.' }, 409)
    }
    const response = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(current.last_payment_id)}/refunds`, {
      method: 'POST',
      headers: { ...mpHeaders, 'x-idempotency-key': `refund-${current.last_payment_id}` },
      body: '{}',
    })
    if (!response.ok) {
      console.error('Mercado Pago não devolveu', response.status, await response.text())
      await upsertSubscription(env, patch)
      return json({ error: 'A assinatura foi cancelada, mas a devolução não saiu. Fale com a gente pelo e-mail do site.' }, 502)
    }
    refunded = true
    patch.refunded_at = now.toISOString()
    patch.access_until = now.toISOString()
  }

  const saved = await upsertSubscription(env, patch)
  if (!saved.ok) return json({ error: 'Cancelado no Mercado Pago, mas não consegui salvar. Atualize a página.' }, 500)
  return json({ ok: true, refunded, accessUntil: refunded ? now.toISOString() : (current.access_until ?? null) })
}
