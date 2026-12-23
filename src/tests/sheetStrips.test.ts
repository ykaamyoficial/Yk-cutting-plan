import { describe, expect, it } from 'vitest'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import { validateSheetCutResult } from '../domain/sheet-cutting/resultValidator'
import { isGuillotine } from '../domain/sheet-cutting/stripPacking'
import round2 from './fixtures/auditRound2.json'

describe('sheets in straight rows (Henrique order, 23/12/2026)', () => {
  const input = {
    sheetWidthMm: 1850,
    sheetHeightMm: 2750,
    kerfMm: 3,
    edgeMarginMm: 10,
    items: [
      { id: 'grande', widthMm: 650, heightMm: 350, quantity: 100, allowRotation: true },
      { id: 'tira', widthMm: 500, heightMm: 100, quantity: 50, allowRotation: true },
    ],
    timeLimitMs: 1500,
  }

  it('puts 20 big pieces in 4 rows of 5 on each full sheet, cut in straight cuts', () => {
    const output = optimizeSheetCut(input)
    expect(validateSheetCutResult(input, output).isValid).toBe(true)
    expect(output.requiredSheetCount).toBe(6)
    const full = output.sheets.slice(0, 5)
    for (const sheet of full) {
      expect(sheet.placements.filter((p) => p.itemId === 'grande')).toHaveLength(20)
      expect(isGuillotine(sheet.placements, 3)).toBe(true)
      expect(sheet.utilizationPercentage).toBeGreaterThan(92)
    }
    // Fullest sheets first: the leftover is on the last sheet.
    const usage = output.sheets.map((sheet) => sheet.utilizationPercentage)
    expect([...usage].sort((a, b) => b - a)).toEqual(usage)
  })

  it('tells straight-cut sheets from sheets that need a stopped cut', () => {
    const p = (x: number, y: number, w: number, h: number) => ({
      instanceId: `${x},${y}`, itemId: 'a', xMm: x, yMm: y, widthMm: w, heightMm: h, originalWidthMm: w, originalHeightMm: h, rotated: false,
    })
    expect(isGuillotine([p(0, 0, 100, 50), p(0, 50, 100, 50)], 0)).toBe(true)
    // Pinwheel: no straight cut crosses the whole sheet without cutting a piece.
    expect(isGuillotine([p(0, 0, 200, 100), p(200, 0, 100, 200), p(100, 200, 200, 100), p(0, 100, 100, 200), p(100, 100, 100, 100)], 0)).toBe(false)
  })
})

describe('audit round 2 cases the engine used to miss', () => {
  const cases = JSON.parse(JSON.stringify(round2)) as Array<{ name: string; sheet: number[]; kerf: number; edgeMargin: number; items: number[][]; rotation: boolean }>
  for (const [name, sheets] of [['s202-04-movel', 5], ['s202-08-lote', 27]] as const) {
    it(`${name} needs ${sheets} sheets (one fewer than before)`, () => {
      const c = cases.find((x) => x.name === name)!
      const input = {
        sheetWidthMm: c.sheet[0]!,
        sheetHeightMm: c.sheet[1]!,
        kerfMm: c.kerf,
        edgeMarginMm: c.edgeMargin,
        items: c.items.map(([w, h, q], i) => ({ id: `m${i}`, widthMm: w!, heightMm: h!, quantity: q!, allowRotation: c.rotation })),
        timeLimitMs: 1500,
      }
      const output = optimizeSheetCut(input)
      expect(validateSheetCutResult(input, output).isValid).toBe(true)
      expect(output.requiredSheetCount).toBe(sheets)
    })
  }
})
