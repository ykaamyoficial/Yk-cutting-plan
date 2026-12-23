import { describe, expect, it } from 'vitest'
import { lowerBound } from '../domain/cutting/engine'
import { bestFitDecreasing } from '../domain/cutting/initialSolution'
import { optimizeLinearCut } from '../domain/cutting/optimizer'
import { validateOptimizationResult } from '../domain/cutting/resultValidator'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import { validateSheetCutResult } from '../domain/sheet-cutting/resultValidator'
import engineCases from './fixtures/engineCases.json'

interface BenchCase {
  kind: 'linear' | 'sheet'
  name: string
  stock?: number
  sheet?: [number, number]
  kerf: number
  items: number[][]
  rotation?: boolean
}

const cases = engineCases as BenchCase[]

/** Bars or sheets the previous engine (before engine v2) used on each benchmark case, with 5 s. */
const PREVIOUS_ENGINE: Record<string, number> = {
  'portao-metalon': 15,
  'estrutura-galpao': 36,
  'moveis-tubo': 28,
  'pedido-grande': 106,
  'barra-12m': 35,
  'perto-da-metade': 21,
  'aleatorio-50': 15,
  'aleatorio-150': 35,
  'trincas-perfeitas': 28,
  'pares-perfeitos': 30,
  'armario-cozinha': 4,
  'laser-aco': 5,
  'sem-girar': 4,
  'muitas-pequenas': 2,
  'cortes-perfeitos': 7,
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('cutting engine v2 on the benchmark cases', () => {
  for (const testCase of cases) {
    it(`${testCase.name}: valid, never worse than before, never below the lower bound`, () => {
      if (testCase.kind === 'linear') {
        const input = {
          stockLengthMm: testCase.stock!,
          kerfMm: testCase.kerf,
          items: testCase.items.map(([lengthMm, quantity]) => ({ lengthMm: lengthMm!, quantity: quantity! })),
          timeLimitMs: 3000,
        }
        const output = optimizeLinearCut(input)
        expect(validateOptimizationResult(input, output).isValid).toBe(true)
        expect(output.requiredStockCount).toBeLessThanOrEqual(PREVIOUS_ENGINE[testCase.name]!)
        expect(output.requiredStockCount).toBeGreaterThanOrEqual(output.lowerBoundStockCount!)
        if (output.optimizationStatus === 'proven_minimum') {
          expect(output.requiredStockCount).toBe(output.lowerBoundStockCount)
        }
      } else {
        const input = {
          sheetWidthMm: testCase.sheet![0],
          sheetHeightMm: testCase.sheet![1],
          kerfMm: testCase.kerf,
          items: testCase.items.map(([widthMm, heightMm, quantity], index) => ({
            id: `m${index}`,
            widthMm: widthMm!,
            heightMm: heightMm!,
            quantity: quantity!,
            allowRotation: testCase.rotation ?? true,
          })),
          timeLimitMs: 600,
        }
        const output = optimizeSheetCut(input)
        expect(validateSheetCutResult(input, output).isValid).toBe(true)
        expect(output.requiredSheetCount).toBeLessThanOrEqual(PREVIOUS_ENGINE[testCase.name]!)
        expect(output.requiredSheetCount).toBeGreaterThanOrEqual(output.lowerBoundSheetCount!)
      }
    }, 20_000)
  }
})

describe('cutting engine v2 on random orders', () => {
  it('bars: always valid, never more bars than Best Fit Decreasing, never below the bound', () => {
    const random = mulberry32(99)
    for (let round = 0; round < 60; round++) {
      const stock = [3000, 6000, 12000][round % 3]!
      const kerf = [0, 2, 3, 5][round % 4]!
      const items = Array.from({ length: 1 + Math.floor(random() * 8) }, () => ({
        lengthMm: 1 + Math.floor(random() * (stock - kerf)),
        quantity: 1 + Math.floor(random() * 12),
      }))
      if (round % 10 === 0) items.push({ lengthMm: stock, quantity: 2 })
      const input = { stockLengthMm: stock, kerfMm: kerf, items, timeLimitMs: 300 }
      const output = optimizeLinearCut(input)
      expect(validateOptimizationResult(input, output).isValid).toBe(true)
      const regular = items.filter((item) => item.lengthMm !== stock)
      const pieces = regular.flatMap((item) => Array<number>(item.quantity).fill(item.lengthMm)).sort((a, b) => b - a)
      const whole = items.filter((item) => item.lengthMm === stock).reduce((sum, item) => sum + item.quantity, 0)
      expect(output.requiredStockCount).toBeLessThanOrEqual(bestFitDecreasing(pieces, stock, kerf).length + whole)
      expect(output.requiredStockCount).toBeGreaterThanOrEqual(output.lowerBoundStockCount!)
    }
  }, 60_000)

  it('sheets: always valid (no overlap, kerf kept, rotation only when allowed)', () => {
    const random = mulberry32(5)
    for (let round = 0; round < 25; round++) {
      const width = 600 + Math.floor(random() * 1400)
      const height = 600 + Math.floor(random() * 2400)
      const kerf = Math.floor(random() * 5)
      const allowRotation = round % 2 === 0
      const items = Array.from({ length: 1 + Math.floor(random() * 6) }, (_, index) => ({
        id: `p${index}`,
        widthMm: 20 + Math.floor(random() * (width - 20 - kerf)),
        heightMm: 20 + Math.floor(random() * (height - 20 - kerf)),
        quantity: 1 + Math.floor(random() * 8),
        allowRotation,
      }))
      const input = { sheetWidthMm: width, sheetHeightMm: height, kerfMm: kerf, items, timeLimitMs: 150 }
      const output = optimizeSheetCut(input)
      expect(validateSheetCutResult(input, output).isValid).toBe(true)
      expect(output.requiredSheetCount).toBeGreaterThanOrEqual(output.lowerBoundSheetCount!)
    }
  }, 60_000)

  it('lower bound: Martello-Toth L2 counts pieces that cannot share a bar', () => {
    // three pieces of 60 in bars of 100: total says 2, but no two fit together
    expect(lowerBound([60], [3], 100)).toBe(3)
  })
})
