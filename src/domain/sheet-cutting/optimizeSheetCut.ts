import { expandPieces } from './expandPieces'
import { eliminateSheets, tryEliminateLeastUsedSheets } from './layoutImprovement'
import { compareLayoutScores, scoreLayout, type LayoutScore } from './layoutScoring'
import { HEURISTICS, packAllPieces, type Heuristic, type WorkingSheet } from './maxRects'
import { SORT_STRATEGY_NAMES, sortPieces, type SheetSortStrategyName } from './pieceSortStrategies'
import { validateSheetCutResult } from './resultValidator'
import { optimizeMultiSheet, usableSheetStocks } from './sheetMultiStock'
import { finiteBestStripPlan, isGuillotine, measureOrder, stripPlan } from './stripPacking'
import type {
  ExpandedSheetPiece,
  OptimizeSheetCutInput,
  OptimizeSheetCutOutput,
  OptimizedSheetLayout,
  SheetItemSummary,
} from './types'

const LARGE_INPUT_PIECE_THRESHOLD = 250
const DEFAULT_TIME_LIMIT_MS = 2000
const REDUCED_SORT_STRATEGIES: SheetSortStrategyName[] = ['area-desc', 'max-side-desc']
const REDUCED_HEURISTICS: Heuristic[] = ['best-area', 'best-short-side']

function pieceFitsSheet(piece: ExpandedSheetPiece, sheetWidthMm: number, sheetHeightMm: number, kerfMm: number): boolean {
  const virtualSheetWidthMm = sheetWidthMm + kerfMm
  const virtualSheetHeightMm = sheetHeightMm + kerfMm
  const widthMm = piece.widthMm + kerfMm
  const heightMm = piece.heightMm + kerfMm
  const fitsNormal = widthMm <= virtualSheetWidthMm && heightMm <= virtualSheetHeightMm
  const fitsRotated = piece.allowRotation && heightMm <= virtualSheetWidthMm && widthMm <= virtualSheetHeightMm
  return fitsNormal || fitsRotated
}

function buildOutput(
  sheets: readonly WorkingSheet[],
  input: OptimizeSheetCutInput,
  requestedPieceCount: number,
): OptimizeSheetCutOutput {
  const sheetAreaMm2 = input.sheetWidthMm * input.sheetHeightMm

  const layouts: OptimizedSheetLayout[] = sheets.map((sheet, index) => {
    const usedAreaMm2 = sheet.placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0)
    const freeRectangles = sheet.freeRects
      .map((rect) => ({
        xMm: rect.xMm,
        yMm: rect.yMm,
        widthMm: Math.max(0, Math.min(rect.widthMm, input.sheetWidthMm - rect.xMm)),
        heightMm: Math.max(0, Math.min(rect.heightMm, input.sheetHeightMm - rect.yMm)),
      }))
      .filter((rect) => rect.widthMm > 0 && rect.heightMm > 0)

    return {
      sheetNumber: index + 1,
      placements: sheet.placements,
      usedAreaMm2,
      utilizationPercentage: sheetAreaMm2 > 0 ? (usedAreaMm2 / sheetAreaMm2) * 100 : 0,
      freeRectangles,
    }
  })

  const itemSummaries = new Map<string, SheetItemSummary>()
  for (const item of input.items) {
    itemSummaries.set(item.id, {
      itemId: item.id,
      ...(item.name ? { name: item.name } : {}),
      ...(item.edges ? { edges: item.edges } : {}),
      ...(item.finishedWidthMm !== undefined ? { finishedWidthMm: item.finishedWidthMm, finishedHeightMm: item.finishedHeightMm } : {}),
      ...(item.grain ? { grain: true } : {}),
      widthMm: item.widthMm,
      heightMm: item.heightMm,
      requestedQuantity: item.quantity,
      placedQuantity: 0,
    })
  }
  for (const layout of layouts) {
    for (const placement of layout.placements) {
      const summary = itemSummaries.get(placement.itemId)
      if (summary) summary.placedQuantity += 1
    }
  }

  const placedPieceCount = layouts.reduce((sum, layout) => sum + layout.placements.length, 0)
  const totalPieceAreaM2 = input.items.reduce(
    (sum, item) => sum + (item.widthMm * item.heightMm * item.quantity) / 1_000_000,
    0,
  )
  const totalSheetAreaM2 = (sheetAreaMm2 * layouts.length) / 1_000_000
  const utilizationPercentage = totalSheetAreaM2 > 0 ? (totalPieceAreaM2 / totalSheetAreaM2) * 100 : 0

  return {
    requiredSheetCount: layouts.length,
    sheets: layouts,
    requestedPieceCount,
    placedPieceCount,
    items: Array.from(itemSummaries.values()),
    totalPieceAreaM2,
    totalSheetAreaM2,
    utilizationPercentage,
  }
}

function clock(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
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

/** Martello-Toth L2 lower bound for one-dimensional bin packing (local copy: the two cutting modules stay separate). */
function oneDimensionalBound(sizes: readonly number[], capacity: number): number {
  if (sizes.length === 0) return 0
  const total = sizes.reduce((sum, size) => sum + size, 0)
  let best = Math.ceil(total / capacity - 1e-9)
  const alphas = new Set<number>([0])
  for (const size of sizes) if (2 * size <= capacity) alphas.add(size)
  for (const alpha of alphas) {
    let n1 = 0
    let n2 = 0
    let slack2 = 0
    let sum3 = 0
    for (const size of sizes) {
      if (size > capacity - alpha) n1++
      else if (2 * size > capacity) {
        n2++
        slack2 += capacity - size
      } else if (size >= alpha) sum3 += size
    }
    best = Math.max(best, n1 + n2 + Math.max(0, Math.ceil((sum3 - slack2) / capacity - 1e-9)))
  }
  // Sizes above a (k+1)-th of the capacity: at most k of them per bin.
  for (let k = 2; k <= 6; k++) {
    const count = sizes.filter((size) => size * (k + 1) > capacity).length
    best = Math.max(best, Math.ceil(count / k))
  }
  return best
}

/**
 * Fewest sheets that can possibly hold the pieces: total area (with the kerf around
 * each piece); pieces so large that no two of them fit on one sheet; and two
 * one-dimensional bounds (after Martello and Vigo): pieces wider than half the sheet
 * in every allowed orientation can never sit side by side, so on each sheet their
 * heights add up to at most the sheet height (and the same for tall pieces and widths).
 */
export function sheetLowerBound(pieces: readonly ExpandedSheetPiece[], sheetWidthMm: number, sheetHeightMm: number, kerfMm: number): number {
  const sheetW = sheetWidthMm + kerfMm
  const sheetH = sheetHeightMm + kerfMm
  let area = 0
  let large = 0
  const wideHeights: number[] = []
  const tallWidths: number[] = []
  for (const piece of pieces) {
    const w = piece.widthMm + kerfMm
    const h = piece.heightMm + kerfMm
    area += w * h
    const orientations = piece.allowRotation && w !== h ? [[w, h], [h, w]] : [[w, h]]
    const fitting = orientations.filter(([ow, oh]) => (ow as number) <= sheetW && (oh as number) <= sheetH)
    // Two such pieces can sit neither side by side nor one above the other, in any allowed orientation.
    if (fitting.every(([ow, oh]) => 2 * (ow as number) > sheetW && 2 * (oh as number) > sheetH)) large++
    if (fitting.every(([ow]) => 2 * (ow as number) > sheetW)) {
      wideHeights.push(Math.min(...fitting.map(([, oh]) => oh as number)))
    }
    if (fitting.every(([, oh]) => 2 * (oh as number) > sheetH)) {
      tallWidths.push(Math.min(...fitting.map(([ow]) => ow as number)))
    }
  }
  return Math.max(
    1,
    Math.ceil(area / (sheetW * sheetH) - 1e-9),
    large,
    oneDimensionalBound(wideHeights, sheetH),
    oneDimensionalBound(tallWidths, sheetW),
  )
}

/**
 * Rectangle-packs one or more measures (each with its own quantity) into
 * the fewest whole sheets, mixing sizes on the same sheet and choosing each
 * piece's orientation. Steps, inside one time budget:
 * 1. MaxRects for every (sort order × placement rule) pair, as before.
 * 2. Almox+ elimination: tries to empty each of the 8 least-used sheets,
 *    with every placement rule (the old version tried only the emptiest).
 * 3. Randomised restarts (seeded, so results repeat): the orders are shaken
 *    a little and packed again, until the plan reaches the lower bound, the
 *    time runs out, or a third of the time passes with no sheet saved.
 * Not a proof of optimality unless it reaches the lower bound.
 */
function optimizeCore(input: OptimizeSheetCutInput): OptimizeSheetCutOutput {
  const startTime = clock()
  const deadline = startTime + (input.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS)
  const { sheetWidthMm, sheetHeightMm, kerfMm } = input

  const pieces = expandPieces(input.items)
  if (pieces.length === 0) {
    throw new Error('sheet_cut_no_pieces')
  }

  for (const piece of pieces) {
    if (!pieceFitsSheet(piece, sheetWidthMm, sheetHeightMm, kerfMm)) {
      throw new Error('sheet_cut_piece_does_not_fit')
    }
  }

  const bound = sheetLowerBound(pieces, sheetWidthMm, sheetHeightMm, kerfMm)
  const piecesByInstanceId = new Map(pieces.map((piece) => [piece.instanceId, piece]))
  const useReducedCandidates = pieces.length > LARGE_INPUT_PIECE_THRESHOLD
  const sortStrategies = useReducedCandidates ? REDUCED_SORT_STRATEGIES : SORT_STRATEGY_NAMES
  const heuristics = useReducedCandidates ? REDUCED_HEURISTICS : HEURISTICS

  let bestSheets: WorkingSheet[] | null = null as WorkingSheet[] | null
  let bestScore: LayoutScore | null = null
  const consider = (sheets: WorkingSheet[]) => {
    const score = scoreLayout(sheets, kerfMm)
    if (!bestScore || compareLayoutScores(score, bestScore) < 0) {
      bestScore = score
      bestSheets = sheets
    }
  }

  let lastGain = clock()
  const best = () => bestSheets as unknown as WorkingSheet[]
  const take = (sheets: WorkingSheet[]) => {
    const before = bestSheets ? best().length : Infinity
    consider(sheets)
    if (best().length < before) lastGain = clock()
  }

  // 1. Every fixed order × rule (the previous engine's whole search).
  for (const sortStrategy of sortStrategies) {
    const ordered = sortPieces(pieces, sortStrategy)
    for (const heuristic of heuristics) {
      take(packAllPieces(ordered, sheetWidthMm, sheetHeightMm, kerfMm, heuristic))
    }
  }
  if (!bestSheets) {
    throw new Error('sheet_cut_no_capacity')
  }

  // 2. Previous elimination, then the stronger one.
  const firstBest: WorkingSheet[] = best()
  const oldImproved = tryEliminateLeastUsedSheets(firstBest, piecesByInstanceId, kerfMm)
  if (oldImproved.length < firstBest.length) take(oldImproved)
  if (best().length > bound) take(eliminateSheets(best(), piecesByInstanceId, kerfMm))

  // 2b. Plans in straight rows and columns, then value-corrected rounds over the whole order.
  const geometry = { sheetWidthMm, sheetHeightMm, kerfMm }
  const typeIds = measureOrder(pieces)
  const prices = typeIds.map(() => 1)
  const stripRound = (transpose: boolean) => {
    const { sheets } = stripPlan(pieces, geometry, prices, transpose, deadline, clock)
    take(sheets)
    if (sheets.length > bound) take(eliminateSheets(sheets, piecesByInstanceId, kerfMm, 4))
    // Value correction: measures on wasteful sheets become more valuable next time.
    const sheetArea = (sheetWidthMm + kerfMm) * (sheetHeightMm + kerfMm)
    for (const sheet of sheets) {
      const used = sheet.placements.reduce((sum, p) => sum + (p.widthMm + kerfMm) * (p.heightMm + kerfMm), 0)
      const fill = Math.max(0.3, used / sheetArea)
      for (const placement of sheet.placements) {
        const t = typeIds.indexOf(placement.itemId)
        prices[t] = 0.75 * prices[t]! + 0.25 / fill
      }
    }
  }
  stripRound(false)
  stripRound(true)
  for (const transpose of [false, true]) {
    if (clock() > deadline) break
    const sheets = finiteBestStripPlan(pieces, geometry, null, transpose, Math.min(deadline, clock() + (deadline - startTime) / 8), clock)
    take(sheets)
    if (sheets.length > bound) take(eliminateSheets(sheets, piecesByInstanceId, kerfMm, 4))
  }

  // 3. Randomised restarts, until the plan reaches the lower bound, the time runs out,
  //    or new tries have stopped helping (no sheet saved for a third of the time).
  const patienceMs = Math.max(300, (deadline - startTime) / 3)
  const random = mulberry32(2024)
  const keys: Array<(piece: ExpandedSheetPiece) => number> = [
    (p) => p.widthMm * p.heightMm,
    (p) => Math.max(p.widthMm, p.heightMm),
    (p) => p.widthMm + p.heightMm,
  ]
  let round = 0
  while (best().length > bound && clock() < deadline && clock() - lastGain < patienceMs) {
    round++
    if (round % 3 === 0) {
      stripRound(round % 2 === 0)
      continue
    }
    const key = keys[round % keys.length]!
    const noise = 0.15 + 0.35 * random()
    const ordered = pieces
      .map((piece) => ({ piece, value: key(piece) * (1 + noise * (random() - 0.5)) }))
      .sort((a, b) => b.value - a.value)
      .map((entry) => entry.piece)
    const heuristic = HEURISTICS[Math.floor(random() * HEURISTICS.length)]!
    const packed = packAllPieces(ordered, sheetWidthMm, sheetHeightMm, kerfMm, heuristic)
    if (packed.length > best().length + 1) continue
    take(eliminateSheets(packed, piecesByInstanceId, kerfMm, 4))
  }

  // Polish: a sheet that needs stopped cuts is laid out again in straight rows or
  // columns, with the same pieces, when they still fit on one sheet.
  const polished = (bestSheets as unknown as WorkingSheet[]).map((sheet) => {
    if (isGuillotine(sheet.placements, kerfMm)) return sheet
    const sheetPieces = sheet.placements.map((placement) => piecesByInstanceId.get(placement.instanceId)!)
    for (const transpose of [false, true]) {
      const { sheets } = stripPlan(sheetPieces, geometry, null, transpose)
      if (sheets.length === 1 && isGuillotine(sheets[0]!.placements, kerfMm)) return sheets[0]!
    }
    return sheet
  })

  // Fullest sheets first, so the leftover ends up on the last sheet.
  const finalSheets = [...polished].sort(
    (a, b) =>
      b.placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0) - a.placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0),
  )
  const output = buildOutput(finalSheets, input, pieces.length)
  output.lowerBoundSheetCount = bound
  output.optimizationStatus = finalSheets.length <= bound ? 'proven_minimum' : 'best_found'
  output.calculationTimeMs = Math.round(clock() - startTime)
  return output
}

/**
 * Plans the sheets. With an edge margin, the pieces are packed on the inner area
 * (the sheet less the margin on all four sides) and then shifted by the margin; usage
 * and leftover still count the whole sheet, since the margin strip is lost material.
 */
export function optimizeSheetCut(input: OptimizeSheetCutInput): OptimizeSheetCutOutput {
  const extras = usableSheetStocks(input)
  if (extras.length > 0) {
    const output = optimizeMultiSheet(input, extras, optimizeSingleSize)
    const validation = validateSheetCutResult(input, output)
    if (!validation.isValid) {
      console.error('Resultado do corte de chapas reprovado na validação:', validation.errors)
      throw new Error('invalid_sheet_cutting_result')
    }
    return output
  }
  return optimizeSingleSize({ ...input, extraStocks: undefined })
}

/** The plan on one sheet size only (the engine as it always was). */
export function optimizeSingleSize(input: OptimizeSheetCutInput): OptimizeSheetCutOutput {
  const marginMm = input.edgeMarginMm ?? 0
  if (!Number.isFinite(marginMm) || marginMm < 0) throw new Error('sheet_cut_invalid_margin')
  if (2 * marginMm >= input.sheetWidthMm || 2 * marginMm >= input.sheetHeightMm) {
    throw new Error('sheet_cut_margin_too_large')
  }

  let output: OptimizeSheetCutOutput
  if (marginMm === 0) {
    output = optimizeCore(input)
  } else {
    const inner = optimizeCore({
      ...input,
      sheetWidthMm: input.sheetWidthMm - 2 * marginMm,
      sheetHeightMm: input.sheetHeightMm - 2 * marginMm,
      edgeMarginMm: 0,
    })
    const sheetAreaMm2 = input.sheetWidthMm * input.sheetHeightMm
    const sheets = inner.sheets.map((sheet) => ({
      ...sheet,
      placements: sheet.placements.map((placement) => ({ ...placement, xMm: placement.xMm + marginMm, yMm: placement.yMm + marginMm })),
      freeRectangles: sheet.freeRectangles.map((rect) => ({ ...rect, xMm: rect.xMm + marginMm, yMm: rect.yMm + marginMm })),
      utilizationPercentage: (sheet.usedAreaMm2 / sheetAreaMm2) * 100,
    }))
    const totalSheetAreaM2 = (sheetAreaMm2 * sheets.length) / 1_000_000
    output = {
      ...inner,
      sheets,
      totalSheetAreaM2,
      utilizationPercentage: totalSheetAreaM2 > 0 ? (inner.totalPieceAreaM2 / totalSheetAreaM2) * 100 : 0,
    }
  }

  output.edgeMarginMm = marginMm

  const validation = validateSheetCutResult(input, output)
  if (!validation.isValid) {
    console.error('Resultado do corte de chapas reprovado na validação:', validation.errors)
    throw new Error('invalid_sheet_cutting_result')
  }
  return output
}
