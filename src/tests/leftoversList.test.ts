import { describe, expect, it } from 'vitest'
import { addLeftovers, barOffcuts, isStoredLeftoverList, sheetOffcuts, takeLeftovers, usedFromList } from '../leftovers/leftovers'

let n = 0
const id = () => `id${n++}`
const now = new Date('2026-12-23T12:00:00Z')

describe('lista de sobras', () => {
  it('junta peças iguais do mesmo material e tira as usadas', () => {
    let list = addLeftovers([], [{ kind: 'linear', material: 'Metalon 20x20', lengthMm: 1200, widthMm: null, quantity: 1 }], id, now)
    list = addLeftovers(list, [{ kind: 'linear', material: ' metalon 20X20 ', lengthMm: 1200, widthMm: null, quantity: 2 }], id, now)
    expect(list).toHaveLength(1)
    expect(list[0]?.quantity).toBe(3)
    expect(isStoredLeftoverList(list)).toBe(true)
    const after = takeLeftovers(list, new Map([[list[0]?.id as string, 3]]))
    expect(after).toHaveLength(0)
  })

  it('chapa girada é a mesma sobra', () => {
    let list = addLeftovers([], [{ kind: 'sheet', material: 'MDF', lengthMm: 500, widthMm: 700, quantity: 1 }], id, now)
    list = addLeftovers(list, [{ kind: 'sheet', material: 'MDF', lengthMm: 700, widthMm: 500, quantity: 1 }], id, now)
    expect(list).toHaveLength(1)
  })

  it('conta só as sobras da lista usadas pelo plano', () => {
    const rows = [
      { id: 'r1', sourceId: 's1' },
      { id: 'r2' },
    ]
    const used = usedFromList(rows, ['r1', 'r1', 'r2', undefined])
    expect([...used]).toEqual([['s1', 2]])
  })

  it('sobras das barras acima do mínimo', () => {
    const result = {
      stockLengthMm: 6000,
      kerfMm: 3,
      requiredStockCount: 2,
      totalRequestedPieces: 2,
      optimizationStatus: 'best_found' as const,
      calculationTimeMs: 1,
      bars: [
        { barNumber: 1, pieces: [{ lengthMm: 5000 }], piecesLengthMm: 5000, cutCount: 1, kerfLossMm: 3, consumedLengthMm: 5003, leftoverMm: 997 },
        { barNumber: 2, pieces: [{ lengthMm: 5800 }], piecesLengthMm: 5800, cutCount: 1, kerfLossMm: 3, consumedLengthMm: 5803, leftoverMm: 197 },
      ],
    }
    expect(barOffcuts(result, 300)).toEqual([{ lengthMm: 997, quantity: 1 }])
  })

  it('sobras das chapas: faixa ao lado e faixa acima das peças', () => {
    const result = {
      requiredSheetCount: 1,
      edgeMarginMm: 10,
      sheets: [
        {
          sheetNumber: 1,
          placements: [{ instanceId: 'a#0', itemId: 'a', xMm: 10, yMm: 10, widthMm: 1000, heightMm: 2000, originalWidthMm: 1000, originalHeightMm: 2000, rotated: false }],
          usedAreaMm2: 2_000_000,
          utilizationPercentage: 39,
          freeRectangles: [],
        },
      ],
      requestedPieceCount: 1,
      placedPieceCount: 1,
      items: [],
      totalPieceAreaM2: 2,
      totalSheetAreaM2: 5,
      utilizationPercentage: 39,
    }
    // Chapa 1850 × 2750, margem 10, corte 3: ao lado 1850-10-1010-3 = 827 × 2730; acima 1000 × (2750-10-2010-3) = 727.
    expect(sheetOffcuts(result, 1850, 2750, 3, 300)).toEqual([
      { widthMm: 827, lengthMm: 2730, quantity: 1 },
      { widthMm: 1000, lengthMm: 727, quantity: 1 },
    ])
  })
})
