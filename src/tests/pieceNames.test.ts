import { describe, expect, it } from 'vitest'
import { nameBarPieces } from '../features/cutting-order/useCuttingOrder'
import { barPieceLabels } from '../features/labels/pieceLabels'
import { planLabels } from '../features/sheet-cutting/sheetLabels'
import { groupedSequenceLabel } from '../shared/formatters/sequence'

const bar = (pieces: number[]) => ({
  barNumber: 1,
  pieces: pieces.map((lengthMm) => ({ lengthMm })),
  piecesLengthMm: 0,
  cutCount: pieces.length,
  kerfLossMm: 0,
  consumedLengthMm: 0,
  leftoverMm: 0,
})

describe('nome das peças', () => {
  it('devolve os nomes às barras na ordem das linhas', () => {
    const bars = nameBarPieces([bar([1200, 1200, 1200, 750])], [
      { lengthMm: 1200, quantity: 2, name: 'travessa' },
      { lengthMm: 1200, quantity: 1, name: 'pé' },
      { lengthMm: 750, quantity: 1 },
    ])
    expect(bars[0]?.pieces.map((p) => p.name)).toEqual(['travessa', 'travessa', 'pé', undefined])
    expect(groupedSequenceLabel(bars[0]?.pieces ?? [])).toBe('2 peças de 1.200 mm (travessa) + 1 peça de 1.200 mm (pé) + 1 peça de 750 mm')
  })

  it('sem nomes, nada muda', () => {
    const bars = [bar([500])]
    expect(nameBarPieces(bars, [{ lengthMm: 500, quantity: 1 }])).toBe(bars)
  })

  it('o nome entra na chapa quando cabe uma segunda linha', () => {
    const placement = { instanceId: 'a#0', itemId: 'a', xMm: 0, yMm: 0, widthMm: 800, heightMm: 600, originalWidthMm: 800, originalHeightMm: 600, rotated: false }
    const { labels } = planLabels([placement], 1850, 2750, new Map([['a', 'lateral']]))
    expect(labels[0]).toMatchObject({ mode: 'horizontal', name: 'lateral' })
  })

  it('uma etiqueta por peça cortada', () => {
    const order = {
      id: 'o',
      name: 'Portão',
      plans: [
        {
          id: 'p',
          materialName: 'Metalon',
          stockLengthMm: 6000,
          kerfMm: 3,
          items: [],
          calculationStatus: 'calculated' as const,
          result: {
            stockLengthMm: 6000,
            kerfMm: 3,
            requiredStockCount: 1,
            totalRequestedPieces: 2,
            optimizationStatus: 'best_found' as const,
            calculationTimeMs: 1,
            bars: nameBarPieces([bar([1200, 750])], [
              { lengthMm: 1200, quantity: 1, name: 'travessa' },
              { lengthMm: 750, quantity: 1 },
            ]),
          },
        },
      ],
    }
    const labels = barPieceLabels(order)
    expect(labels.map((l) => [l.name, l.size, l.source])).toEqual([
      ['travessa', '1200 mm', 'Barra 01'],
      ['', '750 mm', 'Barra 01'],
    ])
  })
})
