/** Settings the Pages Functions read. Set them in Cloudflare: project > Settings > Variables and Secrets. */
export interface Env {
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
  MP_ACCESS_TOKEN: string
  MP_WEBHOOK_SECRET?: string
  /** Monthly price in reais, e.g. "19.90". Defaults to 19.90. */
  PREMIUM_PRICE_BRL?: string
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

/** Upserts one subscription row with the service-role key (bypasses RLS on purpose: only the server writes subscriptions). */
export async function upsertSubscription(env: Env, row: Record<string, unknown>): Promise<Response> {
  return fetch(`${env.SUPABASE_URL}/rest/v1/subscriptions?on_conflict=user_id`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      // The old service_role key is a JWT and also goes in Authorization; the new
      // "sb_secret_..." keys must only be sent as apikey.
      ...(env.SUPABASE_SERVICE_ROLE_KEY.startsWith('eyJ')
        ? { authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` }
        : {}),
      'content-type': 'application/json',
      prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(row),
  })
}
