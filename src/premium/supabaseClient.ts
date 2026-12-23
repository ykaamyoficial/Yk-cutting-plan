import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const SUPABASE_PUBLIC_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
/** VITE_AUTH_EMAIL=off hides the e-mail code until a sending service is set up for real customers. */
export const EMAIL_SIGN_IN_HIDDEN = import.meta.env.VITE_AUTH_EMAIL === 'off'

/**
 * The Supabase client, or null when the site was built without the Premium
 * settings. The free part of the app works the same either way.
 * PKCE: Google sends back ?code=... (the site's own #page addresses stay untouched).
 */
export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_PUBLIC_KEY ? createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, { auth: { flowType: 'pkce' } }) : null

export const isPremiumConfigured = supabase !== null
