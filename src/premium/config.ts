/** Price shown on the site. The amount actually charged comes from PREMIUM_PRICE_BRL on the server. */

/** True only in the preview build shown inside Claude: there is no account or payment there. */
export const IS_PREVIEW = import.meta.env.VITE_PREVIEW === 'true'
