import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import { validateSheetCutResult } from '../domain/sheet-cutting/resultValidator'
import { validateEdgeMargin, validateSheetPlan } from '../domain/sheet-cutting/validation'
import { SheetCuttingResult } from '../features/sheet-cutting/SheetCuttingResult'
import { normalizeSettings } from '../settings/settings'

const items = [
  { id: 'a', widthMm: 720, heightMm: 560, quantity: 6, allowRotation: true },
  { id: 'b', widthMm: 600, heightMm: 400, quantity: 8, allowRotation: true },
]

describe('edge margin on sheets', () => {
  it('keeps every piece inside the margin on all four edges, and counts the whole sheet in usage', () => {
    const input = { sheetWidthMm: 1830, sheetHeightMm: 2750, kerfMm: 4, edgeMarginMm: 15, items, timeLimitMs: 200 }
    const output = optimizeSheetCut(input)
    expect(validateSheetCutResult(input, output).isValid).toBe(true)
    expect(output.edgeMarginMm).toBe(15)
    for (const sheet of output.sheets) {
      for (const p of sheet.placements) {
        expect(p.xMm).toBeGreaterThanOrEqual(15)
        expect(p.yMm).toBeGreaterThanOrEqual(15)
        expect(p.xMm + p.widthMm).toBeLessThanOrEqual(1830 - 15)
        expect(p.yMm + p.heightMm).toBeLessThanOrEqual(2750 - 15)
      }
      expect(sheet.utilizationPercentage).toBeCloseTo((sheet.usedAreaMm2 / (1830 * 2750)) * 100, 6)
    }
    expect(output.totalSheetAreaM2).toBeCloseTo((1830 * 2750 * output.requiredSheetCount) / 1e6, 6)
  })

  it('needs more sheets when the margin leaves less room, and the proven minimum follows it', () => {
    // Two pieces of 900 fit side by side on 1830 only without a margin.
    const tight = [{ id: 'a', widthMm: 900, heightMm: 2700, quantity: 2, allowRotation: false }]
    const without = optimizeSheetCut({ sheetWidthMm: 1830, sheetHeightMm: 2750, kerfMm: 4, items: tight, timeLimitMs: 100 })
    const withMargin = optimizeSheetCut({ sheetWidthMm: 1830, sheetHeightMm: 2750, kerfMm: 4, edgeMarginMm: 20, items: tight, timeLimitMs: 100 })
    expect(without.requiredSheetCount).toBe(1)
    expect(withMargin.requiredSheetCount).toBe(2)
    expect(withMargin.optimizationStatus).toBe('proven_minimum')
  })

  it('treats a missing margin (older saved plans) as no margin', () => {
    const output = optimizeSheetCut({ sheetWidthMm: 1830, sheetHeightMm: 2750, kerfMm: 4, items, timeLimitMs: 100 })
    expect(output.edgeMarginMm).toBe(0)
    expect(Math.min(...output.sheets[0]!.placements.map((p) => p.xMm))).toBe(0)
  })

  it('explains a margin that leaves no room, and pieces that no longer fit', () => {
    expect(validateEdgeMargin(null, 1830, 2750)).toBeNull()
    expect(validateEdgeMargin(-1, 1830, 2750)).toMatch(/negativa/)
    expect(validateEdgeMargin(915, 1830, 2750)).toMatch(/não sobra espaço/)
    const plan = validateSheetPlan({
      sheetWidthMm: 1830,
      sheetLengthMm: 2750,
      kerfMm: 4,
      edgeMarginMm: 20,
      allowRotation: false,
      items: [{ id: 'x', widthMm: 1800, lengthMm: 600, quantity: 1 }],
    })
    expect(plan.isValid).toBe(false)
    expect(plan.itemErrors.get('x')!.fitError).toMatch(/20 mm de margem nas bordas \(sobram 1790 × 2710 mm\)/)
    expect(() => optimizeSheetCut({ sheetWidthMm: 100, sheetHeightMm: 100, kerfMm: 0, edgeMarginMm: 50, items, timeLimitMs: 10 })).toThrow(
      'sheet_cut_margin_too_large',
    )
  })

  it('draws the margin band and names it in the legend', () => {
    const result = optimizeSheetCut({ sheetWidthMm: 1830, sheetHeightMm: 2750, kerfMm: 4, edgeMarginMm: 15, items, timeLimitMs: 100 })
    const { container } = render(
      <SheetCuttingResult materialName="MDF" result={result} sheetWidthMm={1830} sheetHeightMm={2750} kerfMm={4} />,
    )
    expect(container.querySelector('[data-testid="sheet-edge-margin"]')).toBeTruthy()
    expect(container.querySelector('.sheet-layout-legend')!.textContent).toMatch(/margem de 15 mm em\s*cada borda/)
  })

  it('keeps the default margin in the settings, and reads older settings without it as empty', () => {
    expect(normalizeSettings({ defaultSheetEdgeMarginMm: 12 }).defaultSheetEdgeMarginMm).toBe(12)
    expect(normalizeSettings({}).defaultSheetEdgeMarginMm).toBeNull()
  })
})
