import { describe, expect, it } from 'vitest'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'

const base = { sheetWidthMm: 1850, sheetHeightMm: 2750, kerfMm: 3, edgeMarginMm: 10, timeLimitMs: 600 }
const item = (id: string, widthMm: number, heightMm: number, quantity: number) => ({ id, widthMm, heightMm, quantity, allowRotation: true })

describe('chapas: sobras e outros tamanhos', () => {
  it('sem sobras nem outros tamanhos o resultado é o de sempre', () => {
    const items = [item('a', 600, 400, 10)]
    const before = optimizeSheetCut({ ...base, items })
    const after = optimizeSheetCut({ ...base, items, extraStocks: [] })
    expect(after.sheets.map((s) => s.placements)).toEqual(before.sheets.map((s) => s.placements))
    expect(after.usedLeftoverCount).toBeUndefined()
  })

  it('usa a sobra antes de abrir chapa nova', () => {
    // 19 peças de 600 × 400: 18 cabem numa chapa inteira, a última precisaria de outra chapa.
    const items = [item('a', 600, 400, 19)]
    const plain = optimizeSheetCut({ ...base, items })
    expect(plain.requiredSheetCount).toBe(2)
    const out = optimizeSheetCut({
      ...base,
      items,
      extraStocks: [{ id: 's1', widthMm: 700, heightMm: 500, quantity: 1, kind: 'leftover' }],
    })
    expect(out.requiredSheetCount).toBe(1)
    expect(out.usedLeftoverCount).toBe(1)
    const leftover = out.sheets.find((s) => s.stockKind === 'leftover')
    expect(leftover?.stockId).toBe('s1')
    expect(leftover?.stockWidthMm).toBe(700)
    expect(out.placedPieceCount).toBe(19)
  })

  it('não usa sobra onde a peça não cabe', () => {
    const items = [item('a', 900, 900, 2)]
    const out = optimizeSheetCut({
      ...base,
      items,
      extraStocks: [{ id: 's1', widthMm: 500, heightMm: 500, quantity: 3, kind: 'leftover' }],
    })
    expect(out.usedLeftoverCount ?? 0).toBe(0)
    expect(out.requiredSheetCount).toBe(1)
  })

  it('troca uma chapa inteira por meia chapa quando sobra espaço', () => {
    const items = [item('a', 600, 400, 22)]
    const out = optimizeSheetCut({
      ...base,
      items,
      extraStocks: [{ id: 'm', widthMm: 1850, heightMm: 1375, quantity: null, kind: 'new' }],
    })
    const sizes = out.sheets.map((s) => `${s.stockWidthMm}x${s.stockHeightMm}`).sort()
    expect(sizes).toEqual(['1850x1375', '1850x2750'])
  })
})
