import { describe, expect, it } from 'vitest'
import { optimizeLinearCut } from '../domain/cutting/optimizer'
import audit from './fixtures/leftoverAudit.json'

const base = { stockLengthMm: 6000, kerfMm: 3, timeLimitMs: 800 }

describe('barras: sobras e outros tamanhos', () => {
  it('sem sobras nem outros tamanhos o resultado é o de sempre', () => {
    const items = [
      { lengthMm: 1200, quantity: 8 },
      { lengthMm: 750, quantity: 6 },
    ]
    const before = optimizeLinearCut({ ...base, items })
    const after = optimizeLinearCut({ ...base, items, extraStocks: [] })
    expect(after.bars).toEqual(before.bars)
    expect(after.requiredStockCount).toBe(before.requiredStockCount)
    expect(after.usedLeftoverCount).toBeUndefined()
  })

  it('usa a sobra antes de abrir barra nova', () => {
    const items = [{ lengthMm: 1200, quantity: 6 }]
    expect(optimizeLinearCut({ ...base, items }).requiredStockCount).toBe(2)
    const out = optimizeLinearCut({
      ...base,
      items,
      extraStocks: [{ id: 's1', lengthMm: 2500, quantity: 1, kind: 'leftover' }],
    })
    expect(out.requiredStockCount).toBe(1)
    expect(out.usedLeftoverCount).toBe(1)
    const leftover = out.bars.find((bar) => bar.stockKind === 'leftover')
    expect(leftover?.stockLengthMm).toBe(2500)
    expect(leftover?.stockId).toBe('s1')
    expect(leftover?.pieces).toHaveLength(2)
  })

  it('não gasta a sobra quando ela não poupa barra nova', () => {
    const items = [{ lengthMm: 1000, quantity: 3 }]
    const out = optimizeLinearCut({
      ...base,
      items,
      extraStocks: [{ id: 's1', lengthMm: 2100, quantity: 2, kind: 'leftover' }],
    })
    // 3 peças de 1000 cabem em duas sobras de 2100 (2 + 1): nenhuma barra nova.
    expect(out.requiredStockCount).toBe(0)
    expect(out.usedLeftoverCount).toBe(2)
  })

  it('mistura barras de 6 m e de 3 m para gastar menos', () => {
    const items = [{ lengthMm: 1400, quantity: 5 }]
    expect(optimizeLinearCut({ ...base, items }).requiredStockCount).toBe(2)
    const out = optimizeLinearCut({ ...base, items, extraStocks: [{ id: 'n3', lengthMm: 3000, quantity: null, kind: 'new' }] })
    const lengths = out.bars.map((bar) => bar.stockLengthMm).sort()
    expect(lengths).toEqual([3000, 6000])
    expect(out.usedLeftoverCount).toBe(0)
  })

  it('peça do tamanho exato da sobra usa a sobra inteira', () => {
    const out = optimizeLinearCut({
      ...base,
      items: [{ lengthMm: 1500, quantity: 1 }],
      extraStocks: [{ id: 's1', lengthMm: 1500, quantity: 1, kind: 'leftover' }],
    })
    expect(out.requiredStockCount).toBe(0)
    expect(out.bars[0]?.cutCount).toBe(0)
  })
})

describe('auditoria de sobras (barras): nunca pior que sem sobras', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cases = (audit as any[]).filter((c) => c.kind === 'linear')
  it.each(cases.slice(0, 20))('$name', (c) => {
    const base = { stockLengthMm: c.stock, kerfMm: c.kerf, items: c.items.map(([lengthMm, quantity]: number[]) => ({ lengthMm, quantity })), timeLimitMs: 300 }
    const plain = optimizeLinearCut(base)
    const out = optimizeLinearCut({ ...base, extraStocks: c.extras.map((e: any) => ({ id: e.id, lengthMm: e.len, quantity: e.q, kind: e.kind })) })
    const newLength = (bars: typeof out.bars) => bars.filter((b) => (b.stockKind ?? 'new') === 'new').reduce((s, b) => s + (b.stockLengthMm ?? c.stock), 0)
    expect(newLength(out.bars)).toBeLessThanOrEqual(newLength(plain.bars))
  })
})
