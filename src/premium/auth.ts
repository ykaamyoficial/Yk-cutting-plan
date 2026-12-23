/**
 * Sign-in helpers: which ways to enter are switched on, and plain Portuguese for every
 * error Supabase Auth can give (expired or used code, wrong code, too many e-mails...).
 */

export interface AuthProviders {
  /** Google is switched on in Supabase (Authentication > Sign In / Providers). */
  google: boolean
  /** E-mail sign-in is switched on and not hidden by VITE_AUTH_EMAIL=off. */
  email: boolean
}

export const NO_PROVIDERS: AuthProviders = { google: false, email: false }

/** Seconds before another code can be asked for (Supabase's default is one per 60 s). */
export const RESEND_WAIT_SECONDS = 60

/** Reads Supabase's public settings to show only the ways to enter that are on. */
export async function fetchAuthProviders(url: string, publicKey: string, emailHidden: boolean): Promise<AuthProviders> {
  try {
    const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/settings`, { headers: { apikey: publicKey } })
    if (!response.ok) return { google: false, email: !emailHidden }
    const body = (await response.json()) as { external?: Record<string, boolean>; disable_signup?: boolean }
    return { google: body.external?.google === true, email: !emailHidden && body.external?.email !== false }
  } catch {
    // Without the settings, offer e-mail (on by default in Supabase) and keep Google hidden.
    return { google: false, email: !emailHidden }
  }
}

interface AuthErrorLike {
  code?: string
  status?: number
  message?: string
  name?: string
}

/** Turns a Supabase Auth error into a message a carpenter can act on. */
export function authErrorMessage(error: AuthErrorLike | null | undefined, googleOn = false): string | null {
  if (!error) return null
  const code = (error.code ?? '').toLowerCase()
  const text = (error.message ?? '').toLowerCase()
  const google = googleOn ? ' Ou entre com o Google.' : ''
  if (code === 'otp_expired' || text.includes('expired')) return 'Esse código venceu ou já foi usado. Peça um código novo.'
  if (code === 'invalid_credentials' || code === 'otp_invalid' || text.includes('token has expired or is invalid') || text.includes('invalid otp') || text.includes('invalid token'))
    return 'Código errado. Confira os números no e-mail mais recente e digite de novo.'
  if (code === 'email_address_not_authorized' || text.includes('not authorized'))
    return `Ainda não consigo mandar e-mail para esse endereço.${googleOn ? ' Entre com o Google, que funciona na hora.' : ' O cadastro por e-mail abre em breve.'}`
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || error.status === 429 || text.includes('rate limit'))
    return `Muitos e-mails pedidos agora. Espere alguns minutos e peça de novo.${google}`
  if (code === 'email_address_invalid' || code === 'validation_failed' || text.includes('invalid format') || text.includes('is invalid'))
    return 'Esse e-mail não parece certo. Confira e tente de novo.'
  if (code === 'signup_disabled') return 'Novos cadastros estão fechados no momento.'
  if (code === 'provider_disabled' || text.includes('provider is not enabled')) return 'Essa forma de entrar ainda não está ligada. Use outra.'
  if (error.name === 'AuthRetryableFetchError' || text.includes('fetch')) return 'Sem conexão com o servidor. Confira a internet e tente de novo.'
  return `Não consegui fazer isso agora. Tente de novo em instantes.${google}`
}

/**
 * When a link from the e-mail fails (expired, already used) or Google sign-in is cancelled,
 * Supabase comes back with error=... in the address. Returns the message, or null.
 */
export function authErrorFromUrl(href: string): string | null {
  const url = new URL(href)
  const params = new URLSearchParams(url.search)
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const error = params.get('error') ?? hash.get('error')
  if (!error) return null
  const code = params.get('error_code') ?? hash.get('error_code') ?? ''
  if (code === 'otp_expired') return 'Esse link do e-mail venceu ou já foi usado. Peça um código novo para entrar.'
  if (error === 'access_denied') return 'A entrada foi cancelada. Tente de novo quando quiser.'
  return 'Não consegui completar a entrada. Tente de novo.'
}

/** Removes Supabase's error parameters from the address, keeping the page the person was on. */
export function cleanAuthErrorFromUrl(href: string): string {
  const url = new URL(href)
  for (const key of ['error', 'error_code', 'error_description']) url.searchParams.delete(key)
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const hadHashError = hash.has('error')
  const search = url.searchParams.toString()
  return url.pathname + (search ? `?${search}` : '') + (hadHashError ? '#conta' : url.hash)
}

/** Six to eight digits, as Supabase sends (6 by default). */
export function normalizeCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, 8)
}

export type SignInMethod = 'google' | 'email' | 'other'

export function signInMethod(provider: string | undefined): SignInMethod {
  if (provider === 'google') return 'google'
  if (provider === 'email') return 'email'
  return 'other'
}
