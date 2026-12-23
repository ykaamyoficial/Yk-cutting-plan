import { buildBarResult } from './calculations'
import { solveLinear } from './engine'
import { normalizeItems } from './normalize'
import { validateOptimizationResult } from './resultValidator'
import type { OptimizeLinearCutInput, OptimizeLinearCutOutput } from './types'

const DEFAULT_TIME_LIMIT_MS = 3000

function clock(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

/**
 * Finds the fewest whole bars that produce every requested piece and lays the
 * pieces out on them (see engine.ts for the method). Pure function: no React,
 * no DOM; runs in a Web Worker in the app so the screen never freezes.
 */
export function optimizeLinearCut(input: OptimizeLinearCutInput): OptimizeLinearCutOutput {
  const startTime = clock()
  const deadline = startTime + (input.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS)
  const { stockLengthMm, kerfMm } = input

  const normalized = normalizeItems(input.items)

  // A piece exactly as long as the stock bar always takes a whole bar, uncut (spec section 12 exception).
  const dedicatedBars: number[][] = []
  const regular = normalized.filter((item) => {
    if (item.lengthMm !== stockLengthMm) return true
    for (let i = 0; i < item.quantity; i++) dedicatedBars.push([item.lengthMm])
    return false
  })

  const lengths = regular.map((item) => item.lengthMm) // already longest first
  const solution = solveLinear({
    weights: lengths.map((length) => length + kerfMm),
    demands: regular.map((item) => item.quantity),
    capacity: stockLengthMm,
    deadline,
    now: clock,
  })

  const regularBars = solution.bins
    .map((bin) => bin.map((type) => lengths[type] as number))
    // fullest bars first, so the leftover ends up in the last bars
    .sort((a, b) => b.reduce((s, x) => s + x, 0) - a.reduce((s, x) => s + x, 0))

  const allBars = [...dedicatedBars, ...regularBars]
  const bars = allBars.map((pieces, index) => buildBarResult(index + 1, pieces, stockLengthMm, kerfMm))

  const output: OptimizeLinearCutOutput = {
    requiredStockCount: bars.length,
    lowerBoundStockCount: solution.lowerBound + dedicatedBars.length,
    bars,
    optimizationStatus: solution.provenOptimal ? 'proven_minimum' : 'best_found',
    calculationTimeMs: Math.round(clock() - startTime),
  }

  const validation = validateOptimizationResult(input, output)
  if (!validation.isValid) {
    console.error('Resultado do otimizador reprovado na validação:', validation.errors)
    throw new Error('invalid_optimization_result')
  }

  return output
}
