import { isValidWebhookSignature, preapprovalToSubscriptionRow, type MercadoPagoPreapproval } from '../_lib/mercadopago'
import { json, missingSettings, upsertSubscription, type PagesContext } from '../_lib/env'

/**
 * POST /api/mercadopago-webhook
 * Mercado Pago calls this when a subscription changes. We never trust the
 * body: we read the subscription back from Mercado Pago with our own token
 * and only then update the user's Premium status.
 */
export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const missing = missingSettings(env, ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'MP_ACCESS_TOKEN'])
  if (missing.length > 0) return json({ error: 'not configured', missing }, 503)

  const url = new URL(request.url)
  const body = (await request.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string } }
  const type = body.type ?? body.topic ?? url.searchParams.get('type') ?? url.searchParams.get('topic')
  const dataId = url.searchParams.get('data.id') ?? body.data?.id ?? url.searchParams.get('id')

  // Payments and other topics are acknowledged and ignored: only the subscription itself decides Premium.
  if (type !== 'subscription_preapproval' || !dataId) return json({ ignored: true })

  if (env.MP_WEBHOOK_SECRET) {
    const valid = await isValidWebhookSignature({
      secret: env.MP_WEBHOOK_SECRET,
      signatureHeader: request.headers.get('x-signature'),
      requestId: request.headers.get('x-request-id'),
      dataId,
    })
    if (!valid) return json({ error: 'invalid signature' }, 401)
  }

  const mpResponse = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(dataId)}`, {
    headers: { authorization: `Bearer ${env.MP_ACCESS_TOKEN}` },
  })
  if (!mpResponse.ok) return json({ error: 'preapproval not found' }, 502)

  const row = preapprovalToSubscriptionRow((await mpResponse.json()) as MercadoPagoPreapproval)
  if (!row) return json({ ignored: true })

  const saved = await upsertSubscription(env, { ...row })
  if (!saved.ok) return json({ error: 'could not save' }, 500)
  return json({ ok: true, status: row.status })
}
