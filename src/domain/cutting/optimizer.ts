import { buildBarResult } from './calculations'
import { solveLinear } from './engine'
import { solveMultiStock, type MultiStock } from './multiStock'
import { normalizeItems } from './normalize'
import { validateOptimizationResult } from './resultValidator'
import type { CuttingBarResult, OptimizeLinearCutInput, OptimizeLinearCutOutput, StockOption } from './types'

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
  const extras = usableExtraStocks(input.extraStocks, stockLengthMm)
  if (extras.length > 0) return finish(input, multiStockOutput(input, extras, normalized, deadline), startTime)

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

  return finish(input, output, startTime)
}

/** Other lengths worth using: valid sizes and leftovers with a count, different from the main one when new. */
function usableExtraStocks(extras: StockOption[] | undefined, mainLength: number): StockOption[] {
  if (!extras) return []
  const seenNew = new Set<number>([mainLength])
  return extras.filter((stock) => {
    if (!Number.isInteger(stock.lengthMm) || stock.lengthMm <= 0) return false
    if (stock.kind === 'leftover') return Number.isInteger(stock.quantity) && (stock.quantity as number) > 0
    if (seenNew.has(stock.lengthMm)) return false
    seenNew.add(stock.lengthMm)
    return true
  })
}

function multiStockOutput(
  input: OptimizeLinearCutInput,
  extras: StockOption[],
  normalized: Array<{ lengthMm: number; quantity: number }>,
  deadline: number,
): OptimizeLinearCutOutput {
  const { stockLengthMm, kerfMm } = input
  const stocks: MultiStock[] = [
    { index: 0, lengthMm: stockLengthMm, quantity: null, kind: 'new' },
    ...extras.map((stock, i) => ({
      index: i + 1,
      lengthMm: stock.lengthMm,
      quantity: stock.kind === 'leftover' ? stock.quantity : null,
      kind: stock.kind,
    })),
  ]
  const solved = solveMultiStock({
    stocks,
    lengths: normalized.map((item) => item.lengthMm),
    demands: normalized.map((item) => item.quantity),
    kerfMm,
    deadline,
    now: clock,
  })
  const loadOf = (pieces: readonly number[]) => pieces.reduce((sum, x) => sum + x, 0)
  const ordered = [...solved.bins].sort((a, b) => {
    const ka = (stocks[a.stock] as MultiStock).kind === 'leftover' ? 0 : 1
    const kb = (stocks[b.stock] as MultiStock).kind === 'leftover' ? 0 : 1
    return ka - kb || loadOf(b.pieces) - loadOf(a.pieces)
  })
  const bars: CuttingBarResult[] = ordered.map((bin, index) => {
    const stock = stocks[bin.stock] as MultiStock
    const bar = buildBarResult(index + 1, bin.pieces, stock.lengthMm, kerfMm)
    bar.stockLengthMm = stock.lengthMm
    bar.stockKind = stock.kind
    if (bin.stock > 0) bar.stockId = (extras[bin.stock - 1] as StockOption).id
    return bar
  })
  const leftoverCount = bars.filter((bar) => bar.stockKind === 'leftover').length
  return {
    requiredStockCount: bars.length - leftoverCount,
    usedLeftoverCount: leftoverCount,
    bars,
    // With several lengths there is no proof of the best plan, only the best one found.
    optimizationStatus: 'best_found',
    calculationTimeMs: 0,
  }
}

function finish(input: OptimizeLinearCutInput, output: OptimizeLinearCutOutput, startTime: number): OptimizeLinearCutOutput {
  output.calculationTimeMs = Math.round(clock() - startTime)
  const validation = validateOptimizationResult(input, output)
  if (!validation.isValid) {
    console.error('Resultado do otimizador reprovado na validação:', validation.errors)
    throw new Error('invalid_optimization_result')
  }

  return output
}
