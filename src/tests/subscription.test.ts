// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost as checkout } from '../../functions/api/checkout'
import { onRequestPost as webhook } from '../../functions/api/mercadopago-webhook'
import { onRequestGet as plans } from '../../functions/api/plans'
import { onRequestPost as cancel } from '../../functions/api/subscription/cancel'
import type { Env } from '../../functions/_lib/env'
import { canRefund, displayState, isActive, parseReference, pricesFromSettings, yearlySaving, type SubscriptionRecord } from '../../functions/_lib/plans'

const USER = '11111111-2222-3333-4444-555555555555'
const SECRET = 'segredo-de-teste'
const env: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
  MP_ACCESS_TOKEN: 'TEST-token',
  MP_WEBHOOK_SECRET: SECRET,
  APP_URL: 'https://site.test',
}

/** In-memory Supabase and Mercado Pago: nothing leaves the test, nothing is charged. */
interface Fake {
  subscriptions: Map<string, SubscriptionRecord>
  payments: Map<string, Record<string, unknown>>
  mp: Map<string, unknown>
  calls: { method: string; url: string; body: unknown }[]
}
let fake: Fake

function respond(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

beforeEach(() => {
  fake = { subscriptions: new Map(), payments: new Map(), mp: new Map(), calls: [] }
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input)
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    fake.calls.push({ method, url: input, body })
    if (url.host === 'db.test') {
      if (url.pathname === '/auth/v1/user') {
        return (init.headers as Record<string, string>).authorization === 'Bearer token-ok' ? respond(200, { id: USER, email: 'cliente@teste.com' }) : respond(401, {})
      }
      if (url.pathname === '/rest/v1/subscriptions' && method === 'GET') {
        const id = url.searchParams.get('user_id')?.replace('eq.', '') ?? ''
        const row = fake.subscriptions.get(id)
        return respond(200, row ? [row] : [])
      }
      if (url.pathname === '/rest/v1/subscriptions' && method === 'POST') {
        fake.subscriptions.set(body.user_id, { ...(fake.subscriptions.get(body.user_id) ?? {}), ...body })
        return new Response(null, { status: 201 })
      }
      if (url.pathname === '/rest/v1/subscription_payments' && method === 'POST') {
        if (fake.payments.has(body.payment_id)) return respond(201, [])
        fake.payments.set(body.payment_id, body)
        return respond(201, [body])
      }
    }
    if (url.host === 'api.mercadopago.com') {
      if (method === 'POST' && url.pathname === '/preapproval') return respond(201, { id: 'pre-1', init_point: 'https://mp.test/assinar' })
      if (method === 'POST' && url.pathname === '/checkout/preferences') return respond(201, { id: 'pref-1', init_point: 'https://mp.test/pix' })
      if (method === 'PUT' && url.pathname.startsWith('/preapproval/')) return respond(200, { status: 'cancelled' })
      if (method === 'POST' && url.pathname.endsWith('/refunds')) return respond(201, { id: 'refund-1', status: 'approved' })
      const item = fake.mp.get(url.pathname)
      return item ? respond(200, item) : respond(404, {})
    }
    throw new Error(`unexpected fetch ${method} ${input}`)
  })
})

afterEach(() => vi.unstubAllGlobals())

async function signedNotice(type: string, id: string, secret = SECRET) {
  const ts = '1766500000'
  const requestId = `req-${id}-${Math.random()}`
  const manifest = `id:${id.toLowerCase()};request-id:${requestId};ts:${ts};`
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest))), (b) => b.toString(16).padStart(2, '0')).join('')
  return new Request(`https://site.test/api/mercadopago-webhook?type=${type}&data.id=${id}`, {
    method: 'POST',
    headers: { 'x-signature': `ts=${ts},v1=${sig}`, 'x-request-id': requestId, 'content-type': 'application/json' },
    body: JSON.stringify({ type, data: { id } }),
  })
}

function post(path: string, body: unknown, token = 'token-ok') {
  return new Request(`https://site.test${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
}

function cardSubscription(status = 'authorized') {
  fake.mp.set('/preapproval/pre-1', { id: 'pre-1', status, external_reference: `premium|${USER}|monthly|subscription`, next_payment_date: '2027-01-23T12:00:00Z' })
}

function cardCharge(chargeId: string, paymentId: string, status: string, date: string, amount = 19.9) {
  fake.mp.set(`/authorized_payments/${chargeId}`, { id: chargeId, preapproval_id: 'pre-1', payment: { id: paymentId, status } })
  fake.mp.set(`/v1/payments/${paymentId}`, { id: paymentId, status, transaction_amount: amount, currency_id: 'BRL', date_approved: date, payment_type_id: 'credit_card', external_reference: null })
}

const sub = () => fake.subscriptions.get(USER) ?? null

describe('planos e preços', () => {
  it('preços vêm das configurações do servidor, com padrão 19,90 e 199', async () => {
    expect(await (await plans({ request: new Request('https://site.test/api/plans'), env })).json()).toMatchObject({ prices: { monthly: 19.9, yearly: 199 }, pixPlans: ['yearly'] })
    const custom = { ...env, PREMIUM_PRICE_MONTHLY_BRL: '24,90', PREMIUM_PRICE_YEARLY_BRL: '249' }
    expect(await (await plans({ request: new Request('https://site.test/api/plans'), env: custom })).json()).toMatchObject({ prices: { monthly: 24.9, yearly: 249 } })
  })

  it('referência liga o pagamento à pessoa e recusa lixo', () => {
    expect(parseReference(`premium|${USER}|yearly|once`)).toEqual({ userId: USER, plan: 'yearly', mode: 'once' })
    expect(parseReference(USER)).toEqual({ userId: USER, plan: 'monthly', mode: 'subscription' })
    expect(parseReference(`premium|${USER}|semanal|once`)).toBeNull()
    expect(parseReference(`premium|${USER}|monthly|once`)).toBeNull()
    expect(parseReference('qualquer coisa')).toBeNull()
  })
})

describe('checkout', () => {
  it('cartão mensal cria a assinatura no Mercado Pago e fica pendente, sem acesso', async () => {
    const response = await checkout({ request: post('/api/checkout', { plan: 'monthly' }), env })
    expect(await response.json()).toEqual({ url: 'https://mp.test/assinar' })
    const sent = fake.calls.find((c) => c.url.endsWith('/preapproval'))?.body as { auto_recurring: Record<string, unknown>; external_reference: string }
    expect(sent.auto_recurring).toMatchObject({ frequency: 1, frequency_type: 'months', transaction_amount: 19.9, currency_id: 'BRL' })
    expect(sent.external_reference).toBe(`premium|${USER}|monthly|subscription`)
    expect(sub()).toMatchObject({ status: 'pending', mp_preapproval_id: 'pre-1' })
    expect(isActive(sub(), new Date())).toBe(false)
  })

  it('anual é pago uma vez (cartão à vista ou Pix), sem assinatura que renova', async () => {
    const once = await checkout({ request: post('/api/checkout', { plan: 'yearly' }), env })
    expect(await once.json()).toEqual({ url: 'https://mp.test/pix' })
    expect(fake.calls.some((c) => c.url.endsWith('/preapproval'))).toBe(false)
    const pref = fake.calls.find((c) => c.url.endsWith('/checkout/preferences'))?.body as {
      payment_methods: { excluded_payment_types: { id: string }[]; installments: number }
      items: { unit_price: number }[]
      external_reference: string
    }
    expect(pref.payment_methods).toEqual({ excluded_payment_types: [{ id: 'ticket' }], installments: 1 })
    expect(pref.items[0]?.unit_price).toBe(199)
    expect(pref.external_reference).toBe(`premium|${USER}|yearly|once`)
    expect((await checkout({ request: post('/api/checkout', { plan: 'semanal' }), env })).status).toBe(400)
  })

  it('sem login não abre pagamento; sem configuração avisa', async () => {
    expect((await checkout({ request: post('/api/checkout', {}, 'token-ruim'), env })).status).toBe(401)
    expect((await checkout({ request: post('/api/checkout', {}), env: { ...env, MP_ACCESS_TOKEN: '' } })).status).toBe(503)
  })
})

describe('avisos do Mercado Pago', () => {
  it('aviso sem assinatura certa é recusado, e sem o segredo configurado nada é aceito', async () => {
    cardSubscription()
    cardCharge('ch-1', 'pay-1', 'approved', '2026-12-23T12:00:00Z')
    expect((await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-1', 'falso'), env })).status).toBe(401)
    expect((await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-1'), env: { ...env, MP_WEBHOOK_SECRET: undefined } })).status).toBe(503)
    expect(sub()).toBeNull()
  })

  it('aviso assinado de algo que não existe no Mercado Pago não muda nada', async () => {
    expect(await (await webhook({ request: await signedNotice('subscription_authorized_payment', 'nao-existe'), env })).json()).toEqual({ ignored: true })
    expect(await (await webhook({ request: await signedNotice('payment', 'nao-existe'), env })).json()).toEqual({ ignored: true })
    expect(sub()).toBeNull()
  })

  it('cobrança aprovada libera um mês mais 3 dias; aviso repetido não estende de novo', async () => {
    cardSubscription()
    cardCharge('ch-1', 'pay-1', 'approved', '2026-12-23T12:00:00Z')
    await webhook({ request: await signedNotice('subscription_preapproval', 'pre-1'), env })
    expect(isActive(sub(), new Date('2026-12-23T13:00:00Z'))).toBe(false)
    await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-1'), env })
    expect(sub()).toMatchObject({ status: 'authorized', access_until: '2027-01-26T12:00:00.000Z', first_paid_at: '2026-12-23T12:00:00.000Z', last_payment_id: 'pay-1' })
    const again = await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-1'), env })
    expect(await again.json()).toEqual({ ok: true, duplicate: true })
    expect(sub()?.access_until).toBe('2027-01-26T12:00:00.000Z')
    // The same card charge also arrives as a "payment" notice: ignored, it was counted by its subscription.
    expect(await (await webhook({ request: await signedNotice('payment', 'pay-1'), env })).json()).toEqual({ ignored: true })
    expect(displayState(sub(), new Date('2027-01-10T00:00:00Z'))).toBe('active')
  })

  it('renovação: o próximo mês conta a partir da cobrança, sem acumular os dias extras', async () => {
    cardSubscription()
    cardCharge('ch-1', 'pay-1', 'approved', '2026-12-23T12:00:00Z')
    await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-1'), env })
    cardCharge('ch-2', 'pay-2', 'approved', '2027-01-23T12:00:00Z')
    await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-2'), env })
    expect(sub()?.access_until).toBe('2027-02-26T12:00:00.000Z')
  })

  it('pagamento recusado: avisa e mantém até o fim do pago; depois termina', async () => {
    cardSubscription()
    cardCharge('ch-1', 'pay-1', 'approved', '2026-12-23T12:00:00Z')
    await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-1'), env })
    cardCharge('ch-2', 'pay-2', 'rejected', '2027-01-23T12:00:00Z')
    await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-2'), env })
    cardSubscription('paused')
    await webhook({ request: await signedNotice('subscription_preapproval', 'pre-1'), env })
    expect(sub()).toMatchObject({ status: 'paused', last_payment_status: 'rejected', access_until: '2027-01-26T12:00:00.000Z' })
    expect(displayState(sub(), new Date('2027-01-24T00:00:00Z'))).toBe('payment_failed')
    expect(isActive(sub(), new Date('2027-01-27T00:00:00Z'))).toBe(false)
    expect(displayState(sub(), new Date('2027-01-27T00:00:00Z'))).toBe('ended')
  })

  it('aviso fora de ordem: a assinatura "autorizada" chegando depois não mexe no acesso', async () => {
    cardSubscription()
    cardCharge('ch-1', 'pay-1', 'approved', '2026-12-23T12:00:00Z')
    await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-1'), env })
    await webhook({ request: await signedNotice('subscription_preapproval', 'pre-1'), env })
    expect(sub()?.access_until).toBe('2027-01-26T12:00:00.000Z')
  })

  it('anual: um ano a partir do pagamento; pagar de novo antes soma mais um ano; valor baixo não libera', async () => {
    const pix = (id: string, date: string, amount = 199, type = 'bank_transfer') =>
      fake.mp.set(`/v1/payments/${id}`, { id, status: 'approved', transaction_amount: amount, currency_id: 'BRL', date_approved: date, payment_type_id: type, external_reference: `premium|${USER}|yearly|once` })
    pix('pix-1', '2026-12-23T12:00:00Z')
    await webhook({ request: await signedNotice('payment', 'pix-1'), env })
    expect(sub()).toMatchObject({ method: 'pix', plan: 'yearly', access_until: '2027-12-23T12:00:00.000Z' })
    pix('pix-2', '2027-12-01T12:00:00Z', 179, 'credit_card')
    await webhook({ request: await signedNotice('payment', 'pix-2'), env })
    expect(sub()).toMatchObject({ access_until: '2028-12-23T12:00:00.000Z', method: 'card' })
    expect(displayState(sub(), new Date('2028-01-10T00:00:00Z'))).toBe('active')
    pix('pix-3', '2028-01-01T12:00:00Z', 1)
    expect(await (await webhook({ request: await signedNotice('payment', 'pix-3'), env })).json()).toMatchObject({ ignored: true })
    expect(sub()?.access_until).toBe('2028-12-23T12:00:00.000Z')
    expect(displayState(sub(), new Date('2029-01-01T00:00:00Z'))).toBe('ended')
  })
})

describe('cancelar e reembolso', () => {
  async function paidOn(date: string) {
    cardSubscription()
    cardCharge('ch-1', 'pay-1', 'approved', date)
    await webhook({ request: await signedNotice('subscription_preapproval', 'pre-1'), env })
    await webhook({ request: await signedNotice('subscription_authorized_payment', 'ch-1'), env })
  }

  it('cancelar para a cobrança no Mercado Pago e mantém o Premium até o fim do pago', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T12:00:00Z'))
    await paidOn('2026-12-23T12:00:00Z')
    const response = await cancel({ request: post('/api/subscription/cancel', {}), env })
    expect(await response.json()).toMatchObject({ ok: true, refunded: false, accessUntil: '2027-01-26T12:00:00.000Z' })
    expect(fake.calls.some((c) => c.method === 'PUT' && c.url.endsWith('/preapproval/pre-1') && (c.body as { status: string }).status === 'cancelled')).toBe(true)
    expect(displayState(sub(), new Date())).toBe('cancelling')
    // Too late for money back: 13 days after the first payment.
    expect(canRefund(sub(), new Date())).toBe(false)
    expect((await cancel({ request: post('/api/subscription/cancel', { refund: true }), env })).status).toBe(409)
    expect(fake.calls.some((c) => c.url.endsWith('/refunds'))).toBe(false)
    vi.useRealTimers()
  })

  it('nos 7 dias: devolve o último pagamento e o Premium acaba na hora', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-26T12:00:00Z'))
    await paidOn('2026-12-23T12:00:00Z')
    expect(canRefund(sub(), new Date())).toBe(true)
    const response = await cancel({ request: post('/api/subscription/cancel', { refund: true }), env })
    expect(await response.json()).toMatchObject({ ok: true, refunded: true })
    expect(fake.calls.some((c) => c.method === 'POST' && c.url.endsWith('/v1/payments/pay-1/refunds'))).toBe(true)
    expect(isActive(sub(), new Date(Date.now() + 1000))).toBe(false)
    expect(canRefund(sub(), new Date())).toBe(false)
    vi.useRealTimers()
  })
})

describe('promoção do anual', () => {
  const promo = { ...env, PREMIUM_PROMO_YEARLY_BRL: '179', PREMIUM_PROMO_UNTIL: '2027-01-31' }

  it('vale até o fim do último dia em Brasília e depois volta sozinha ao preço normal', () => {
    expect(pricesFromSettings(promo, new Date('2027-01-31T23:00:00-03:00'))).toMatchObject({ yearly: 179, yearlyRegular: 199 })
    expect(pricesFromSettings(promo, new Date('2027-02-01T00:00:01-03:00'))).toMatchObject({ yearly: 199, promoUntil: null })
    expect(pricesFromSettings({ ...promo, PREMIUM_PROMO_UNTIL: '' }, new Date('2027-01-10'))).toMatchObject({ yearly: 199 })
    expect(pricesFromSettings({ ...promo, PREMIUM_PROMO_YEARLY_BRL: '250' }, new Date('2027-01-10'))).toMatchObject({ yearly: 199 })
  })

  it('economia contra 12 mensalidades de 19,90 (R$ 238,80)', () => {
    expect(yearlySaving({ monthly: 19.9, yearly: 199 })).toEqual({ amount: 39.8, percent: 17 })
    expect(yearlySaving({ monthly: 19.9, yearly: 179 })).toEqual({ amount: 59.8, percent: 25 })
  })

  it('quem decide o preço é o servidor: R$ 179 enquanto a promoção vale, R$ 199 depois', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-10T12:00:00Z'))
    const unitPrices = () => fake.calls.filter((c) => c.url.endsWith('/checkout/preferences')).map((c) => (c.body as { items: { unit_price: number }[] }).items[0]?.unit_price)
    await checkout({ request: post('/api/checkout', { plan: 'yearly', price: 1 }), env: promo })
    vi.setSystemTime(new Date('2027-02-02T12:00:00Z'))
    await checkout({ request: post('/api/checkout', { plan: 'yearly' }), env: promo })
    expect(unitPrices()).toEqual([179, 199])
    vi.useRealTimers()
  })
})

describe('cartão no próprio site (formulário do Mercado Pago)', () => {
  it('com o código do cartão, a assinatura mensal já nasce autorizada no e-mail da conta e pelo preço do servidor', async () => {
    const response = await checkout({ request: post('/api/checkout', { plan: 'monthly', cardToken: 'tok_abc12345' }), env })
    expect(await response.json()).toMatchObject({ ok: true })
    const sent = fake.calls.find((c) => c.url.endsWith('/preapproval'))?.body as Record<string, unknown> & { auto_recurring: { transaction_amount: number } }
    expect(sent).toMatchObject({ card_token_id: 'tok_abc12345', status: 'authorized', payer_email: 'cliente@teste.com' })
    expect(sent.auto_recurring.transaction_amount).toBe(19.9)
    // Access still waits for the approved charge.
    expect(isActive(sub(), new Date())).toBe(false)
  })

  it('código de cartão estranho, ou no anual, é recusado sem chamar o Mercado Pago', async () => {
    expect((await checkout({ request: post('/api/checkout', { plan: 'monthly', cardToken: '<script>' }), env })).status).toBe(400)
    expect((await checkout({ request: post('/api/checkout', { plan: 'yearly', cardToken: 'tok_abc12345' }), env })).status).toBe(400)
    expect(fake.calls.some((c) => c.url.includes('mercadopago'))).toBe(false)
  })

  it('cartão recusado pelo Mercado Pago vira uma mensagem clara', async () => {
    const original = globalThis.fetch
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) =>
      input.endsWith('/preapproval') ? new Response('{"message":"card rejected"}', { status: 400 }) : original(input, init),
    )
    const response = await checkout({ request: post('/api/checkout', { plan: 'monthly', cardToken: 'tok_abc12345' }), env })
    expect(response.status).toBe(402)
    expect(await response.json()).toEqual({ error: 'O cartão foi recusado. Confira os dados ou use outro cartão.' })
  })
})

describe('teste com credenciais de teste', () => {
  it('com o comprador de teste configurado (só na prévia), ele é o pagador; sem ele, é o e-mail da conta', async () => {
    const testEnv = { ...env, MP_TEST_PAYER_EMAIL: 'test_user_1@testuser.com' }
    await checkout({ request: post('/api/checkout', { plan: 'monthly', cardToken: 'tok_abc12345' }), env: testEnv })
    await checkout({ request: post('/api/checkout', { plan: 'yearly' }), env })
    const pre = fake.calls.find((c) => c.url.endsWith('/preapproval'))?.body as { payer_email: string }
    const pref = fake.calls.find((c) => c.url.endsWith('/checkout/preferences'))?.body as { payer: { email: string } }
    expect(pre.payer_email).toBe('test_user_1@testuser.com')
    expect(pref.payer.email).toBe('cliente@teste.com')
  })
})
