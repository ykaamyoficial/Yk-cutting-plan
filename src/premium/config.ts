/** Price shown on the site. The amount actually charged comes from PREMIUM_PRICE_BRL on the server. */
export const PREMIUM_PRICE_LABEL = (import.meta.env.VITE_PREMIUM_PRICE_LABEL as string | undefined) ?? 'R$ 19,90 por mês'

/** True only in the preview build shown inside Claude: there is no account or payment there. */
export const IS_PREVIEW = import.meta.env.VITE_PREVIEW === 'true'
