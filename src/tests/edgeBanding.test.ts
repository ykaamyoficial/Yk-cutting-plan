import { describe, expect, it } from 'vitest'
import { cutSize, edgesCode, tapeLengthMm } from '../domain/sheet-cutting/edgeBanding'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import { normalizeItems } from '../features/sheet-cutting/useSheetCuttingOrder'
import { tapeTotals } from '../features/sheet-cutting/sheetItemInfo'

const all = { c1: true, c2: true, l1: true, l2: true }

describe('fita de borda e veio', () => {
  it('código e metros de fita', () => {
    expect(edgesCode({ c1: true, c2: true, l1: true, l2: false })).toBe('2C 1L')
    // 2 lados de 700 (comprimento) + 1 de 400 (largura)
    expect(tapeLengthMm(400, 700, { c1: true, c2: true, l1: true, l2: false })).toBe(1800)
  })

  it('desconta a fita só quando pedido', () => {
    expect(cutSize(400, 700, all, 1, false)).toEqual({ widthMm: 400, lengthMm: 700 })
    expect(cutSize(400, 700, all, 1, true)).toEqual({ widthMm: 398, lengthMm: 698 })
    expect(cutSize(400, 700, { c1: true, c2: false, l1: false, l2: false }, 2, true)).toEqual({ widthMm: 398, lengthMm: 700 })
  })

  it('peça com veio nunca gira, e a medida de corte já vem sem a fita', () => {
    const items = normalizeItems(
      [
        { widthMm: 400, heightMm: 700, quantity: 2, allowRotation: true, edges: all, grain: true },
        { widthMm: 400, heightMm: 700, quantity: 1, allowRotation: true },
      ],
      { tapeMm: 1, discount: true },
    )
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ widthMm: 398, heightMm: 698, finishedWidthMm: 400, finishedHeightMm: 700, allowRotation: false, grain: true })
    expect(items[1]).toMatchObject({ widthMm: 400, heightMm: 700, allowRotation: true })
    const out = optimizeSheetCut({ sheetWidthMm: 1850, sheetHeightMm: 2750, kerfMm: 3, items, timeLimitMs: 300 })
    const grainPieces = out.sheets.flatMap((s) => s.placements).filter((p) => p.itemId === items[0]?.id)
    expect(grainPieces.every((p) => !p.rotated)).toBe(true)
    expect(tapeTotals(out.items).metres).toBeCloseTo((2 * (2 * 700 + 2 * 400)) / 1000)
  })
})
