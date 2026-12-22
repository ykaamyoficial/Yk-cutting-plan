import { buildPreapprovalRequest } from '../_lib/mercadopago'
import { json, missingSettings, upsertSubscription, type PagesContext } from '../_lib/env'

/**
 * POST /api/checkout
 * The signed-in user (Supabase access token in Authorization) asks for a
 * Premium subscription; we create it at Mercado Pago and return the page
 * where they enter their card. Nothing is charged until they confirm there.
 */
export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const missing = missingSettings(env, ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'MP_ACCESS_TOKEN', 'APP_URL'])
  if (missing.length > 0) {
    return json({ error: 'A assinatura ainda não foi configurada no servidor.', missing }, 503)
  }

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Entre na sua conta para assinar.' }, 401)

  const userResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${token}` },
  })
  if (!userResponse.ok) return json({ error: 'Sua sessão expirou. Entre de novo.' }, 401)
  const user = (await userResponse.json()) as { id?: string; email?: string }
  if (!user.id || !user.email) return json({ error: 'Conta sem e-mail.' }, 400)

  const price = Number(env.PREMIUM_PRICE_BRL ?? '19.90')
  const mpResponse = await fetch('https://api.mercadopago.com/preapproval', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(
      buildPreapprovalRequest({
        userId: user.id,
        email: user.email,
        priceBrl: Number.isFinite(price) && price > 0 ? price : 19.9,
        backUrl: `${env.APP_URL.replace(/\/$/, '')}/?premium=voltou`,
      }),
    ),
  })
  if (!mpResponse.ok) {
    console.error('Mercado Pago recusou a assinatura', mpResponse.status, await mpResponse.text())
    return json({ error: 'Não foi possível abrir o pagamento agora. Tente de novo em instantes.' }, 502)
  }
  const preapproval = (await mpResponse.json()) as { id: string; init_point?: string }
  if (!preapproval.init_point) return json({ error: 'O Mercado Pago não devolveu a página de pagamento.' }, 502)

  await upsertSubscription(env, {
    user_id: user.id,
    status: 'pending',
    mp_preapproval_id: preapproval.id,
    updated_at: new Date().toISOString(),
  })

  return json({ url: preapproval.init_point })
}
