import { json, type PagesContext } from '../_lib/env'
import { PIX_PLANS, pricesFromSettings, REFUND_WINDOW_DAYS, yearlySaving } from '../_lib/plans'

/** GET /api/plans: prices the site shows. They come from the server settings, the same ones the charge uses. */
export async function onRequestGet({ env }: PagesContext): Promise<Response> {
  const prices = pricesFromSettings(env)
  return json({ prices, saving: yearlySaving(prices), pixPlans: PIX_PLANS, refundDays: REFUND_WINDOW_DAYS })
}
