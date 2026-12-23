import type {
  OptimizedSheetLayout,
  OptimizeSheetCutInput,
  OptimizeSheetCutOutput,
  SheetCutItem,
  SheetItemSummary,
  SheetPiecePlacement,
  SheetStockOption,
} from './types'

/**
 * Sheets of more than one size: other new sizes (as many as needed) and
 * leftovers from the shop (a fixed count each), used before new sheets.
 *
 * The plan is scored, in order:
 *   1. the least area of new sheets;
 *   2. the fewest new sheets;
 *   3. the least area of leftovers used (bigger pieces stay in stock).
 *
 * Several plans are built with the single-size engine and the best is kept.
 * One of them is always the plan on the main size alone, so leftovers can
 * never make a plan worse. The edge margin applies to every sheet, leftovers too.
 */

type SingleSize = (input: OptimizeSheetCutInput) => OptimizeSheetCutOutput

interface Stock {
  index: number
  id?: string
  widthMm: number
  heightMm: number
  quantity: number | null
  kind: 'new' | 'leftover'
}

interface Sheet {
  stock: number
  placements: SheetPiecePlacement[]
}

interface Score {
  newArea: number
  newCount: number
  leftoverArea: number
}

function clock(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

/** Other sizes worth using: valid sizes larger than twice the margin, leftovers with a count, new sizes not repeated. */
export function usableSheetStocks(input: OptimizeSheetCutInput): SheetStockOption[] {
  const margin = input.edgeMarginMm ?? 0
  const seen = new Set<string>([`${input.sheetWidthMm}x${input.sheetHeightMm}`])
  return (input.extraStocks ?? []).filter((stock) => {
    if (!Number.isInteger(stock.widthMm) || !Number.isInteger(stock.heightMm)) return false
    if (stock.widthMm <= 2 * margin || stock.heightMm <= 2 * margin) return false
    if (stock.kind === 'leftover') return Number.isInteger(stock.quantity) && (stock.quantity as number) > 0
    const key = `${stock.widthMm}x${stock.heightMm}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function fits(item: SheetCutItem, stock: Stock, kerf: number, margin: number): boolean {
  const w = stock.widthMm - 2 * margin + kerf
  const h = stock.heightMm - 2 * margin + kerf
  const iw = item.widthMm + kerf
  const ih = item.heightMm + kerf
  return (iw <= w && ih <= h) || (item.allowRotation && ih <= w && iw <= h)
}

function area(stock: Stock): number {
  return stock.widthMm * stock.heightMm
}

function score(sheets: readonly Sheet[], stocks: readonly Stock[]): Score {
  const s: Score = { newArea: 0, newCount: 0, leftoverArea: 0 }
  for (const sheet of sheets) {
    const stock = stocks[sheet.stock] as Stock
    if (stock.kind === 'new') {
      s.newArea += area(stock)
      s.newCount++
    } else s.leftoverArea += area(stock)
  }
  return s
}

function better(a: Score, b: Score): boolean {
  if (a.newArea !== b.newArea) return a.newArea < b.newArea
  if (a.newCount !== b.newCount) return a.newCount < b.newCount
  return a.leftoverArea < b.leftoverArea
}

/** Groups placements back into items (same id, same size and rotation rule as the input). */
function itemsOf(placements: readonly SheetPiecePlacement[], byId: ReadonlyMap<string, SheetCutItem>): SheetCutItem[] {
  const counts = new Map<string, number>()
  for (const p of placements) counts.set(p.itemId, (counts.get(p.itemId) ?? 0) + 1)
  return [...counts].map(([id, quantity]) => ({ ...(byId.get(id) as SheetCutItem), quantity }))
}

function subtract(items: readonly SheetCutItem[], placements: readonly SheetPiecePlacement[]): SheetCutItem[] {
  const used = new Map<string, number>()
  for (const p of placements) used.set(p.itemId, (used.get(p.itemId) ?? 0) + 1)
  return items
    .map((item) => ({ ...item, quantity: item.quantity - (used.get(item.id) ?? 0) }))
    .filter((item) => item.quantity > 0)
}

export function optimizeMultiSheet(
  input: OptimizeSheetCutInput,
  extras: readonly SheetStockOption[],
  single: SingleSize,
): OptimizeSheetCutOutput {
  const start = clock()
  const budget = input.timeLimitMs ?? 2000
  const margin = input.edgeMarginMm ?? 0
  const kerf = input.kerfMm
  const items = input.items.filter((item) => item.quantity > 0)
  const byId = new Map(items.map((item) => [item.id, item]))

  const stocks: Stock[] = [
    { index: 0, widthMm: input.sheetWidthMm, heightMm: input.sheetHeightMm, quantity: null, kind: 'new' },
    ...extras.map((stock, i) => ({
      index: i + 1,
      id: stock.id,
      widthMm: stock.widthMm,
      heightMm: stock.heightMm,
      quantity: stock.kind === 'leftover' ? stock.quantity : null,
      kind: stock.kind,
    })),
  ]
  const leftoverCount = new Map<number, number>()
  for (const s of stocks) if (s.kind === 'leftover') leftoverCount.set(s.index, Math.min(s.quantity ?? 0, 200))

  const run = (stock: Stock, list: readonly SheetCutItem[], ms: number): SheetPiecePlacement[][] => {
    const output = single({
      sheetWidthMm: stock.widthMm,
      sheetHeightMm: stock.heightMm,
      kerfMm: kerf,
      edgeMarginMm: margin,
      items: list.map((item) => ({ ...item })),
      timeLimitMs: Math.max(30, ms),
    })
    return output.sheets.map((sheet) => sheet.placements)
  }
  let deadline = start + budget
  const left = () => Math.max(0, deadline - clock())
  const allFit = (stock: Stock, list: readonly SheetCutItem[]) => list.every((item) => fits(item, stock, kerf, margin))

  /** Moves each new sheet onto a leftover (or a smaller new size) that holds all its pieces. */
  const shrink = (sheets: Sheet[], ms: number): Sheet[] => {
    const remaining = new Map(leftoverCount)
    for (const sheet of sheets) {
      const stock = stocks[sheet.stock] as Stock
      if (stock.kind === 'leftover') remaining.set(stock.index, (remaining.get(stock.index) ?? 0) - 1)
    }
    const until = clock() + ms
    const out = sheets.map((sheet) => ({ ...sheet }))
    const order = out
      .map((sheet, i) => ({ i, used: sheet.placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0) }))
      .filter(({ i }) => (stocks[(out[i] as Sheet).stock] as Stock).kind === 'new')
      .sort((a, b) => a.used - b.used)
    for (const { i, used } of order) {
      if (clock() > until) break
      const sheet = out[i] as Sheet
      const current = stocks[sheet.stock] as Stock
      const list = itemsOf(sheet.placements, byId)
      const options = stocks
        .filter((s) => s !== current)
        .filter((s) => (s.kind === 'leftover' ? (remaining.get(s.index) ?? 0) > 0 : area(s) < area(current)))
        .filter((s) => (s.widthMm - 2 * margin) * (s.heightMm - 2 * margin) >= used && allFit(s, list))
        // Leftovers first (they save the whole new sheet), the smallest that might hold the pieces first.
        .sort((a, b) => (a.kind === b.kind ? area(a) - area(b) : a.kind === 'leftover' ? -1 : 1))
      for (const option of options) {
        if (clock() > until) break
        const packed = run(option, list, Math.min(120, until - clock()))
        if (packed.length === 1) {
          out[i] = { stock: option.index, placements: packed[0] as SheetPiecePlacement[] }
          if (option.kind === 'leftover') remaining.set(option.index, (remaining.get(option.index) ?? 0) - 1)
          break
        }
      }
    }
    return out
  }

  const candidates: Sheet[][] = []

  // 1. The main size alone, with the full time the plain plan gets: the plan to beat.
  const main = stocks[0] as Stock
  const mainOutput = single({ ...input, extraStocks: undefined, timeLimitMs: budget })
  const mainPlan = mainOutput.sheets.map((sheet) => ({ stock: 0, placements: sheet.placements }))
  // The other sizes get the same time again on top.
  deadline = clock() + budget
  candidates.push(mainPlan)
  candidates.push(shrink(mainPlan, budget * 0.2))

  // 2. Each other new size alone, then shrunk.
  for (const stock of stocks.slice(1)) {
    if (stock.kind !== 'new' || left() < 50 || !allFit(stock, items)) continue
    const plan = run(stock, items, Math.min(budget * 0.15, left())).map((placements) => ({ stock: stock.index, placements }))
    candidates.push(shrink(plan, Math.min(budget * 0.08, left())))
  }

  // 3. Leftovers filled first, largest first, the rest on the main size.
  const units: Stock[] = []
  for (const s of stocks) for (let k = 0; k < (leftoverCount.get(s.index) ?? 0); k++) units.push(s)
  if (units.length > 0 && left() > 50) {
    units.sort((a, b) => area(b) - area(a))
    let rest = items.map((item) => ({ ...item }))
    const filled: Sheet[] = []
    for (const unit of units) {
      if (rest.length === 0 || left() < 30) break
      const fitting = rest.filter((item) => fits(item, unit, kerf, margin))
      if (fitting.length === 0) continue
      const best = run(unit, fitting, Math.min(100, left() / 2))[0]
      if (!best || best.length === 0) continue
      filled.push({ stock: unit.index, placements: best })
      rest = subtract(rest, best)
    }
    const tail = rest.length > 0 && left() > 0 ? run(main, rest, Math.min(budget * 0.15, left())) : []
    candidates.push([...filled, ...tail.map((placements) => ({ stock: 0, placements }))])
  }

  let best = candidates[0] as Sheet[]
  let bestScore = score(best, stocks)
  for (const candidate of candidates.slice(1)) {
    const s = score(candidate, stocks)
    if (better(s, bestScore)) {
      best = candidate
      bestScore = s
    }
  }
  if (best === mainPlan) {
    return {
      ...mainOutput,
      usedLeftoverCount: 0,
      calculationTimeMs: Math.round(clock() - start),
      sheets: mainOutput.sheets.map((sheet) => ({ ...sheet, stockWidthMm: main.widthMm, stockHeightMm: main.heightMm, stockKind: 'new' as const })),
    }
  }
  return buildOutput(input, stocks, best, clock() - start)
}

function buildOutput(input: OptimizeSheetCutInput, stocks: readonly Stock[], sheets: readonly Sheet[], ms: number): OptimizeSheetCutOutput {
  const usedArea = (placements: readonly SheetPiecePlacement[]) => placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0)
  // Leftovers first (they are cut first), then new sheets fullest first.
  const ordered = [...sheets].sort((a, b) => {
    const ka = (stocks[a.stock] as Stock).kind === 'leftover' ? 0 : 1
    const kb = (stocks[b.stock] as Stock).kind === 'leftover' ? 0 : 1
    return ka - kb || usedArea(b.placements) / area(stocks[b.stock] as Stock) - usedArea(a.placements) / area(stocks[a.stock] as Stock)
  })
  const counters = new Map<string, number>()
  const layouts: OptimizedSheetLayout[] = ordered.map((sheet, index) => {
    const stock = stocks[sheet.stock] as Stock
    const used = usedArea(sheet.placements)
    // Each piece gets a fresh id: the sheets were packed in separate runs.
    const placements = sheet.placements.map((p) => {
      const n = counters.get(p.itemId) ?? 0
      counters.set(p.itemId, n + 1)
      return { ...p, instanceId: `${p.itemId}#${n}` }
    })
    const layout: OptimizedSheetLayout = {
      sheetNumber: index + 1,
      stockWidthMm: stock.widthMm,
      stockHeightMm: stock.heightMm,
      stockKind: stock.kind,
      placements,
      usedAreaMm2: used,
      utilizationPercentage: (used / area(stock)) * 100,
      freeRectangles: [],
    }
    if (stock.id) layout.stockId = stock.id
    return layout
  })

  const summaries = new Map<string, SheetItemSummary>()
  for (const item of input.items) {
    summaries.set(item.id, { itemId: item.id, ...(item.name ? { name: item.name } : {}),
      ...(item.edges ? { edges: item.edges } : {}),
      ...(item.finishedWidthMm !== undefined ? { finishedWidthMm: item.finishedWidthMm, finishedHeightMm: item.finishedHeightMm } : {}),
      ...(item.grain ? { grain: true } : {}), widthMm: item.widthMm, heightMm: item.heightMm, requestedQuantity: item.quantity, placedQuantity: 0 })
  }
  for (const layout of layouts) for (const p of layout.placements) {
    const summary = summaries.get(p.itemId)
    if (summary) summary.placedQuantity++
  }
  const totalPieceAreaM2 = input.items.reduce((sum, item) => sum + (item.widthMm * item.heightMm * item.quantity) / 1_000_000, 0)
  const totalSheetAreaM2 = layouts.reduce((sum, l) => sum + ((l.stockWidthMm as number) * (l.stockHeightMm as number)) / 1_000_000, 0)
  const leftovers = layouts.filter((l) => l.stockKind === 'leftover').length
  const requested = input.items.reduce((sum, item) => sum + item.quantity, 0)
  return {
    requiredSheetCount: layouts.length - leftovers,
    usedLeftoverCount: leftovers,
    optimizationStatus: 'best_found',
    calculationTimeMs: Math.round(ms),
    edgeMarginMm: input.edgeMarginMm ?? 0,
    sheets: layouts,
    requestedPieceCount: requested,
    placedPieceCount: layouts.reduce((sum, l) => sum + l.placements.length, 0),
    items: [...summaries.values()],
    totalPieceAreaM2,
    totalSheetAreaM2,
    utilizationPercentage: totalSheetAreaM2 > 0 ? (totalPieceAreaM2 / totalSheetAreaM2) * 100 : 0,
  }
}
