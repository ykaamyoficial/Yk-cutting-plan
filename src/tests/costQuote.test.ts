import { afterEach, describe, expect, it } from 'vitest'
import type { CuttingPlan } from '../domain/cutting/types'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import type { SheetCuttingPlan } from '../domain/sheet-cutting/types'
import { linearPlanCost, sheetPlanCost } from '../features/cost/planCost'
import { buildQuote, DEFAULT_QUOTE, quoteText, readQuoteDetails, saveQuoteDetails } from '../features/cost/quote'
import { normalizeItems } from '../features/sheet-cutting/useSheetCuttingOrder'

function sheetPlan(prices?: SheetCuttingPlan['prices']): SheetCuttingPlan {
  const items = normalizeItems(
    [{ widthMm: 400, heightMm: 700, quantity: 10, allowRotation: true, edges: { c1: true, c2: true, l1: false, l2: false } }],
    { tapeMm: 0, discount: false },
  )
  const result = optimizeSheetCut({ sheetWidthMm: 1850, sheetHeightMm: 2750, kerfMm: 3, items, timeLimitMs: 200 })
  return { id: 'p', materialName: 'MDF 18', sheetWidthMm: 1850, sheetLengthMm: 2750, kerfMm: 3, allowRotation: true, items: [], result, calculationStatus: 'calculated', prices }
}

const barPlan: CuttingPlan = {
  id: 'b',
  materialName: 'Metalon',
  stockLengthMm: 6000,
  kerfMm: 3,
  items: [],
  calculationStatus: 'calculated',
  prices: { stockPrice: 60, otherCost: 10 },
  result: {
    stockLengthMm: 6000,
    kerfMm: 3,
    requiredStockCount: 2,
    totalRequestedPieces: 3,
    optimizationStatus: 'proven_minimum',
    calculationTimeMs: 1,
    bars: [
      { barNumber: 1, pieces: [{ lengthMm: 3000 }, { lengthMm: 2997 }], piecesLengthMm: 5997, cutCount: 1, kerfLossMm: 3, consumedLengthMm: 6000, leftoverMm: 0 },
      { barNumber: 2, stockLengthMm: 3000, pieces: [{ lengthMm: 1500 }], piecesLengthMm: 1500, cutCount: 1, kerfLossMm: 3, consumedLengthMm: 1503, leftoverMm: 1497 },
      { barNumber: 3, stockKind: 'leftover', stockLengthMm: 1000, pieces: [{ lengthMm: 900 }], piecesLengthMm: 900, cutCount: 1, kerfLossMm: 3, consumedLengthMm: 903, leftoverMm: 97 },
    ],
  },
}

afterEach(() => localStorage.clear())

describe('custo do plano', () => {
  it('sem preço não mostra custo', () => {
    expect(sheetPlanCost(sheetPlan())).toBeNull()
    expect(sheetPlanCost(sheetPlan({ stockPrice: null }))).toBeNull()
  })

  it('chapas: material, fita com sobra de acabamento, outros e desperdício', () => {
    const cost = sheetPlanCost(sheetPlan({ stockPrice: 300, tapePricePerMetre: 2, otherCost: 50 }))!
    expect(cost.stock).toEqual([{ label: 'Chapa 1.850 × 2.750 mm', quantity: 1, unitPrice: 300, total: 300 }])
    // 10 peças × 2 lados de 700 = 14 m, mais 20 lados × 5 cm = 15 m
    expect(cost.tapeMetres).toBeCloseTo(15)
    expect(cost.tapeTotal).toBe(30)
    expect(cost.total).toBe(380)
    // 10 × 0,28 m² numa chapa de 5,0875 m²
    expect(cost.wasteTotal).toBeCloseTo(300 * (1 - 2.8 / 5.0875), 1)
  })

  it('barras: outro tamanho pelo preço proporcional, sobra não custa', () => {
    const cost = linearPlanCost(barPlan)!
    expect(cost.stock).toEqual([
      { label: 'Barra 6.000 mm', quantity: 1, unitPrice: 60, total: 60 },
      { label: 'Barra 3.000 mm', quantity: 1, unitPrice: 30, total: 30 },
    ])
    expect(cost.leftoversUsed).toBe(1)
    expect(cost.total).toBe(100)
    expect(cost.wasteTotal).toBeCloseTo(15.03, 2)
  })
})

describe('orçamento', () => {
  it('margem entra no preço, mão de obra à parte, plano sem preço fica de fora', () => {
    const order = { id: 'o', name: 'Cozinha', plans: [sheetPlan({ stockPrice: 300, tapePricePerMetre: 2 }), { ...sheetPlan(), id: 'q', materialName: 'MDP 15' }] }
    const details = { ...DEFAULT_QUOTE, clientName: 'Ana', laborCost: 400, markupPercent: 50 }
    const quote = buildQuote('sheet', order, details)
    expect(quote.lines).toEqual([
      { description: 'MDF 18, chapa 1.850 × 2.750 mm', quantity: '1 chapa', unitPrice: 450, total: 450 },
      { description: 'Fita de borda para MDF 18', quantity: '15 m', unitPrice: null, total: 45 },
      { description: 'Mão de obra', quantity: '1', unitPrice: null, total: 400 },
    ])
    expect(quote.total).toBe(895)
    expect(quote.plansWithoutPrice).toEqual(['MDP 15'])
    const text = quoteText(quote, details, { name: 'Marcenaria Silva', phone: '(62) 9999-0000' }, new Date(2026, 11, 23))
    expect(text).toContain('*Marcenaria Silva*')
    expect(text).toContain('*Orçamento* para Ana')
    expect(text).toContain('- MDF 18, chapa 1.850 × 2.750 mm: 1 chapa, R$')
    expect(text).toContain('*Total: R$')
    expect(text).toContain('Válido por 7 dias.')
    expect(text).not.toMatch(/margem/i)
  })

  it('guarda os dados do orçamento no aparelho e ignora lixo', () => {
    saveQuoteDetails({ ...DEFAULT_QUOTE, clientName: 'Ana', markupPercent: 20 })
    expect(readQuoteDetails()).toMatchObject({ clientName: 'Ana', markupPercent: 20, validityDays: 7 })
    localStorage.setItem('plano-de-corte:v1:quote', '{"laborCost":-5,"notes":3}')
    expect(readQuoteDetails()).toEqual({ ...DEFAULT_QUOTE, validityDays: 7 })
  })
})
