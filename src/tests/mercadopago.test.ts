// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  buildPreapprovalRequest,
  isValidWebhookSignature,
  preapprovalToSubscriptionRow,
} from '../../functions/_lib/mercadopago'

async function sign(secret: string, dataId: string, requestId: string, ts: string) {
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(manifest)))
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `ts=${ts},v1=${hex}`
}

describe('isValidWebhookSignature', () => {
  it('accepts a correctly signed notification', async () => {
    const header = await sign('segredo', 'abc123', 'req-1', '1704908010')
    await expect(
      isValidWebhookSignature({ secret: 'segredo', signatureHeader: header, requestId: 'req-1', dataId: 'ABC123' }),
    ).resolves.toBe(true)
  })

  it('rejects a wrong secret, a missing header and a tampered id', async () => {
    const header = await sign('segredo', 'abc123', 'req-1', '1704908010')
    await expect(
      isValidWebhookSignature({ secret: 'outro', signatureHeader: header, requestId: 'req-1', dataId: 'abc123' }),
    ).resolves.toBe(false)
    await expect(
      isValidWebhookSignature({ secret: 'segredo', signatureHeader: null, requestId: 'req-1', dataId: 'abc123' }),
    ).resolves.toBe(false)
    await expect(
      isValidWebhookSignature({ secret: 'segredo', signatureHeader: header, requestId: 'req-1', dataId: 'xyz' }),
    ).resolves.toBe(false)
  })
})

describe('preapprovalToSubscriptionRow', () => {
  const now = new Date('2026-12-22T12:00:00Z')

  it('maps an authorized subscription to the user in external_reference', () => {
    expect(
      preapprovalToSubscriptionRow(
        { id: 'pre_1', status: 'authorized', external_reference: 'user-1', next_payment_date: '2027-01-22T12:00:00Z' },
        now,
      ),
    ).toEqual({
      user_id: 'user-1',
      status: 'authorized',
      mp_preapproval_id: 'pre_1',
      next_payment_date: '2027-01-22T12:00:00Z',
      updated_at: now.toISOString(),
    })
  })

  it('never grants Premium for an unknown status, and ignores subscriptions without a user', () => {
    expect(preapprovalToSubscriptionRow({ id: 'p', status: 'something_new', external_reference: 'u' }, now)?.status).toBe(
      'pending',
    )
    expect(preapprovalToSubscriptionRow({ id: 'p', status: 'authorized', external_reference: '' }, now)).toBeNull()
  })
})

describe('buildPreapprovalRequest', () => {
  it('asks for a monthly charge in reais for this user', () => {
    const body = buildPreapprovalRequest({ userId: 'u1', email: 'a@b.com', priceBrl: 19.9, backUrl: 'https://x/?premium=voltou' })
    expect(body).toMatchObject({
      external_reference: 'u1',
      payer_email: 'a@b.com',
      status: 'pending',
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 19.9, currency_id: 'BRL' },
    })
  })
})
