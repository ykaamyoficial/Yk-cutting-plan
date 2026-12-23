import { describe, expect, it } from 'vitest'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import type { SheetCuttingOrder } from '../domain/sheet-cutting/types'
import type { CuttingOrder } from '../domain/cutting/types'
import { normalizeItems } from '../features/sheet-cutting/useSheetCuttingOrder'
import { linearShopList, sheetShopList, shopListCsv, shopListFileName, shopListText } from '../features/shopping/shopList'

function sheetOrder(): SheetCuttingOrder {
  const typed = [
    { widthMm: 350, heightMm: 650, quantity: 4, allowRotation: true, name: 'Lateral', edges: { c1: true, c2: false, l1: true, l2: true }, grain: true },
    { widthMm: 560, heightMm: 300, quantity: 3, allowRotation: true, name: 'Prateleira; meio' },
  ]
  const items = normalizeItems(typed, { tapeMm: 1, discount: true })
  const result = optimizeSheetCut({ sheetWidthMm: 1850, sheetHeightMm: 2750, kerfMm: 3, items, timeLimitMs: 200 })
  return {
    id: 'o',
    name: 'Cozinha da Ana',
    plans: [
      {
        id: 'p',
        materialName: 'MDF Branco 18 mm',
        sheetWidthMm: 1850,
        sheetLengthMm: 2750,
        kerfMm: 3,
        allowRotation: true,
        edgeTapeMm: 1,
        discountEdgeTape: true,
        items: [],
        result,
        calculationStatus: 'calculated',
      },
    ],
  }
}

describe('lista para a loja', () => {
  it('chapas: quantas comprar, fita e peças no tamanho final', () => {
    const list = sheetShopList(sheetOrder())
    expect(list.materials).toHaveLength(1)
    const material = list.materials[0]!
    expect(material.stock).toEqual([{ widthMm: 1850, lengthMm: 2750, quantity: 1 }])
    expect(material.pieces[0]).toMatchObject({ name: 'Lateral', widthMm: 350, lengthMm: 650, quantity: 4, tape: '1C 2L', grain: true })
    // 4 × (650 + 2×350) = 5400 mm + 12 lados × 5 cm
    expect(material.tapeMetres).toBeCloseTo(6)
    const text = shopListText(list, { pieces: true })
    expect(text).toContain('*Pedido: Cozinha da Ana*')
    expect(text).toContain('- 1 chapa de 1.850 × 2.750 mm')
    expect(text).toContain('Fita de borda 1 mm: 6,0 m (já com 5 cm a mais por lado)')
    expect(text).toContain('4 × 350 × 650 · Lateral · fita 1C 2L · veio no comprimento')
    expect(shopListText(list, { pieces: false })).not.toContain('Lateral')
  })

  it('planilha abre certo no Excel brasileiro', () => {
    const csv = shopListCsv(sheetShopList(sheetOrder()))
    expect(csv.startsWith('\uFEFFMaterial;Tipo;Nome;')).toBe(true)
    expect(csv).toContain('MDF Branco 18 mm;Chapa inteira;;1850;2750;1;;')
    expect(csv).toContain('MDF Branco 18 mm;Peça;"Prateleira; meio";560;300;3;;')
    expect(csv).toContain(';Peça;Lateral;350;650;4;1C 2L;sim')
    expect(shopListFileName(sheetShopList(sheetOrder()))).toBe('lista-cozinha-da-ana.csv')
  })

  it('barras: agrupa peças iguais e não conta sobras como compra', () => {
    const order: CuttingOrder = {
      id: 'o',
      name: '',
      plans: [
        {
          id: 'p',
          materialName: 'Metalon 30×30',
          stockLengthMm: 6000,
          kerfMm: 3,
          items: [],
          calculationStatus: 'calculated',
          result: {
            stockLengthMm: 6000,
            kerfMm: 3,
            requiredStockCount: 1,
            usedLeftoverCount: 1,
            totalRequestedPieces: 3,
            optimizationStatus: 'proven_minimum',
            calculationTimeMs: 1,
            bars: [
              { barNumber: 1, pieces: [{ lengthMm: 2000, name: 'Pé' }, { lengthMm: 2000, name: 'Pé' }], piecesLengthMm: 4000, cutCount: 2, kerfLossMm: 6, consumedLengthMm: 4006, leftoverMm: 1994 },
              { barNumber: 2, stockKind: 'leftover', stockLengthMm: 1500, pieces: [{ lengthMm: 900 }], piecesLengthMm: 900, cutCount: 1, kerfLossMm: 3, consumedLengthMm: 903, leftoverMm: 597 },
            ],
          },
        },
      ],
    }
    const list = linearShopList(order)
    expect(list.materials[0]).toMatchObject({ stock: [{ lengthMm: 6000, quantity: 1 }], leftoversUsed: 1 })
    expect(list.materials[0]!.pieces).toEqual([
      { name: 'Pé', lengthMm: 2000, quantity: 2, tape: '', grain: false },
      { name: '', lengthMm: 900, quantity: 1, tape: '', grain: false },
    ])
    const text = shopListText(list, { pieces: true })
    expect(text).toContain('*Pedido*')
    expect(text).toContain('- 1 barra de 6.000 mm')
    expect(text).toContain('2 × 2.000 · Pé')
    expect(shopListFileName(list)).toBe('lista-barras.csv')
  })
})
