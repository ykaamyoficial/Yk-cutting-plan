// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildPreapprovalRequest, isValidWebhookSignature } from '../../functions/_lib/mercadopago'
import { applyPreapprovalStatus, isActive } from '../../functions/_lib/plans'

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

describe('applyPreapprovalStatus', () => {
  const now = new Date('2026-12-22T12:00:00Z')
  const ref = { userId: 'user-1', plan: 'monthly' as const }

  it('keeps the subscription state but never gives Premium by itself', () => {
    const row = applyPreapprovalStatus(null, { id: 'pre_1', status: 'authorized', next_payment_date: '2027-01-22T12:00:00Z' }, ref, now)
    expect(row).toMatchObject({ user_id: 'user-1', status: 'authorized', mp_preapproval_id: 'pre_1', method: 'card', plan: 'monthly' })
    expect(isActive(row, now)).toBe(false)
  })

  it('an unknown status counts as pending', () => {
    expect(applyPreapprovalStatus(null, { id: 'p', status: 'something_new' }, ref, now).status).toBe('pending')
  })
})

describe('buildPreapprovalRequest', () => {
  it('asks for a monthly charge in reais for this user', () => {
    const body = buildPreapprovalRequest({ userId: 'u1', email: 'a@b.com', plan: 'monthly', priceBrl: 19.9, backUrl: 'https://x/?premium=voltou' })
    expect(body).toMatchObject({
      external_reference: 'premium|u1|monthly|subscription',
      payer_email: 'a@b.com',
      status: 'pending',
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 19.9, currency_id: 'BRL' },
    })
  })
})
