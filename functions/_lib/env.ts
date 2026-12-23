import type { SubscriptionRecord } from './plans'

/** Settings the Pages Functions read. Set them in Cloudflare: project > Settings > Variables and Secrets. */
export interface Env {
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
  MP_ACCESS_TOKEN: string
  MP_WEBHOOK_SECRET?: string
  /** Monthly price in reais, e.g. "19.90". Defaults to 19.90. (PREMIUM_PRICE_BRL is the older name.) */
  PREMIUM_PRICE_MONTHLY_BRL?: string
  PREMIUM_PRICE_BRL?: string
  /** Yearly price in reais, e.g. "199". Defaults to 199. */
  PREMIUM_PRICE_YEARLY_BRL?: string
  /** Promotional yearly price and its last day (see plans.ts). Optional. */
  PREMIUM_PROMO_YEARLY_BRL?: string
  PREMIUM_PROMO_UNTIL?: string
  /**
   * Only for tests with Mercado Pago's test credentials, in the Preview environment: the e-mail of a
   * Mercado Pago test buyer, sent as the payer in place of the signed-in person's e-mail (test
   * credentials only accept test users). Never set it in Production.
   */
  MP_TEST_PAYER_EMAIL?: string
  /** Public address of the site, e.g. "https://plano-de-corte.pages.dev". */
  APP_URL: string
}

/** Minimal shape of the context Cloudflare passes to a Pages Function. */
export interface PagesContext {
  request: Request
  env: Env
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

export function missingSettings(env: Partial<Env>, names: (keyof Env)[]): string[] {
  return names.filter((name) => !env[name])
}

function serviceHeaders(env: Env): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    // The old service_role key is a JWT and also goes in Authorization; the new
    // "sb_secret_..." keys must only be sent as apikey.
    ...(env.SUPABASE_SERVICE_ROLE_KEY.startsWith('eyJ') ? { authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } : {}),
  }
}

/** The signed-in person behind the Supabase access token in Authorization, or null. */
export async function authUser(env: Env, request: Request): Promise<{ id: string; email: string } | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${token}` },
  })
  if (!response.ok) return null
  const user = (await response.json()) as { id?: string; email?: string }
  return user.id && user.email ? { id: user.id, email: user.email } : null
}

export async function getSubscription(env: Env, userId: string): Promise<SubscriptionRecord | null> {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=*`, {
    headers: serviceHeaders(env),
  })
  if (!response.ok) throw new Error(`subscriptions read ${response.status}`)
  const rows = (await response.json()) as SubscriptionRecord[]
  return rows[0] ?? null
}

/**
 * Records one Mercado Pago payment. Returns false when it was already recorded, so a repeated
 * notice never extends Premium twice (payment_id is the table's primary key).
 */
export async function recordPaymentOnce(
  env: Env,
  row: { payment_id: string; user_id: string; kind: string; plan: string; amount: number; status: string; paid_at: string | null },
): Promise<boolean> {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/subscription_payments?on_conflict=payment_id`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), 'content-type': 'application/json', prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify(row),
  })
  if (!response.ok) throw new Error(`payment insert ${response.status}`)
  const inserted = (await response.json()) as unknown[]
  return inserted.length > 0
}

/** Upserts one subscription row with the service-role key (bypasses RLS on purpose: only the server writes subscriptions). */
export async function upsertSubscription(env: Env, row: Record<string, unknown>): Promise<Response> {
  return fetch(`${env.SUPABASE_URL}/rest/v1/subscriptions?on_conflict=user_id`, {
    method: 'POST',
    headers: {
      ...serviceHeaders(env),
      'content-type': 'application/json',
      prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(row),
  })
}
