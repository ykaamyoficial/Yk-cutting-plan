/** True only in the preview build shown inside Claude: there is no account or payment there. */
export const IS_PREVIEW = import.meta.env.VITE_PREVIEW === 'true'
/** Mercado Pago public key: turns on the card form inside the site for the monthly plan. */
export const MP_PUBLIC_KEY = (import.meta.env.VITE_MP_PUBLIC_KEY as string | undefined)?.trim() || null
