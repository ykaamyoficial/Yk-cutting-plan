import { describe, expect, it } from 'vitest'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import { validateSheetCutResult } from '../domain/sheet-cutting/resultValidator'
import sheetCases from './fixtures/sheetCases.json'

interface SheetCase {
  name: string
  sheet: number[]
  kerf: number
  items: number[][]
  rotation: boolean
  optimum?: number
}

/** Sheets the engine before v2 used on each harder sheet case. */
const PREVIOUS_ENGINE: Record<string, number> = {
  'perfeito-3-fundo': 4,
  'perfeito-10': 11,
  'perfeito-sem-girar': 7,
  'perfeito-laser': 9,
  'perfeito-raso': 13,
  'cozinha-completa': 9,
  'guarda-roupa': 5,
  'meia-chapa': 6,
  'laser-variado': 10,
  'prateleiras': 4,
  'folga-6': 7,
  'folga-10': 11,
  'folga-sem-girar': 9,
  'folga-laser': 7,
  'folga-grande': 21,
  'folga-fina': 13,
}

describe('sheet engine on the harder sheet cases', () => {
  for (const testCase of sheetCases as SheetCase[]) {
    it(`${testCase.name}: valid, never worse than before, lower bound never above the known optimum`, () => {
      const input = {
        sheetWidthMm: testCase.sheet[0]!,
        sheetHeightMm: testCase.sheet[1]!,
        kerfMm: testCase.kerf,
        items: testCase.items.map(([widthMm, heightMm, quantity], index) => ({
          id: `m${index}`,
          widthMm: widthMm!,
          heightMm: heightMm!,
          quantity: quantity!,
          allowRotation: testCase.rotation,
        })),
        timeLimitMs: 400,
      }
      const output = optimizeSheetCut(input)
      expect(validateSheetCutResult(input, output).isValid).toBe(true)
      expect(output.requiredSheetCount).toBeLessThanOrEqual(PREVIOUS_ENGINE[testCase.name]!)
      expect(output.requiredSheetCount).toBeGreaterThanOrEqual(output.lowerBoundSheetCount!)
      if (testCase.optimum !== undefined) expect(output.lowerBoundSheetCount!).toBeLessThanOrEqual(testCase.optimum)
    })
  }

  it('proves the minimum at once when big pieces can only go two to a sheet', () => {
    const testCase = (sheetCases as SheetCase[]).find((c) => c.name === 'meia-chapa')!
    const output = optimizeSheetCut({
      sheetWidthMm: testCase.sheet[0]!,
      sheetHeightMm: testCase.sheet[1]!,
      kerfMm: testCase.kerf,
      items: testCase.items.map(([widthMm, heightMm, quantity], index) => ({
        id: `m${index}`,
        widthMm: widthMm!,
        heightMm: heightMm!,
        quantity: quantity!,
        allowRotation: testCase.rotation,
      })),
    })
    expect(output.optimizationStatus).toBe('proven_minimum')
    expect(output.requiredSheetCount).toBe(6)
    expect(output.calculationTimeMs!).toBeLessThan(200)
  })

  it('stops early when tries stop helping, well before the time limit', () => {
    const testCase = (sheetCases as SheetCase[]).find((c) => c.name === 'folga-6')!
    const output = optimizeSheetCut({
      sheetWidthMm: testCase.sheet[0]!,
      sheetHeightMm: testCase.sheet[1]!,
      kerfMm: testCase.kerf,
      items: testCase.items.map(([widthMm, heightMm, quantity], index) => ({
        id: `m${index}`,
        widthMm: widthMm!,
        heightMm: heightMm!,
        quantity: quantity!,
        allowRotation: testCase.rotation,
      })),
      timeLimitMs: 3000,
    })
    expect(output.calculationTimeMs!).toBeLessThan(2500)
  })
})
