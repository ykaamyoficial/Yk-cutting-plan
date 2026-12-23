import { expandPieces } from './expandPieces'
import { eliminateSheets, tryEliminateLeastUsedSheets } from './layoutImprovement'
import { compareLayoutScores, scoreLayout, type LayoutScore } from './layoutScoring'
import { HEURISTICS, packAllPieces, type Heuristic, type WorkingSheet } from './maxRects'
import { SORT_STRATEGY_NAMES, sortPieces, type SheetSortStrategyName } from './pieceSortStrategies'
import { validateSheetCutResult } from './resultValidator'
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

/**
 * Fewest sheets that can possibly hold the pieces: total area (with the kerf
 * around each piece), and pieces so large that no two of them fit on one sheet.
 */
export function sheetLowerBound(pieces: readonly ExpandedSheetPiece[], sheetWidthMm: number, sheetHeightMm: number, kerfMm: number): number {
  const sheetW = sheetWidthMm + kerfMm
  const sheetH = sheetHeightMm + kerfMm
  let area = 0
  let large = 0
  for (const piece of pieces) {
    const w = piece.widthMm + kerfMm
    const h = piece.heightMm + kerfMm
    area += w * h
    // Two such pieces can sit neither side by side nor one above the other, in any allowed orientation.
    const bigAsIs = 2 * w > sheetW && 2 * h > sheetH
    const bigRotated = 2 * h > sheetW && 2 * w > sheetH
    if (bigAsIs && (!piece.allowRotation || bigRotated)) large++
  }
  return Math.max(1, Math.ceil(area / (sheetW * sheetH) - 1e-9), large)
}

/**
 * Rectangle-packs one or more measures (each with its own quantity) into
 * the fewest whole sheets, mixing sizes on the same sheet and choosing each
 * piece's orientation. Steps, inside one time budget:
 * 1. MaxRects for every (sort order × placement rule) pair, as before.
 * 2. Almox+ elimination: tries to empty each of the 8 least-used sheets,
 *    with every placement rule (the old version tried only the emptiest).
 * 3. Randomised restarts (seeded, so results repeat): the orders are shaken
 *    a little and packed again, until the time runs out or the plan reaches
 *    the lower bound (area, and pieces too large to share a sheet).
 * Not a proof of optimality unless it reaches the lower bound.
 */
export function optimizeSheetCut(input: OptimizeSheetCutInput): OptimizeSheetCutOutput {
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

  let bestSheets: WorkingSheet[] | null = null
  let bestScore: LayoutScore | null = null
  const consider = (sheets: WorkingSheet[]) => {
    const score = scoreLayout(sheets)
    if (!bestScore || compareLayoutScores(score, bestScore) < 0) {
      bestScore = score
      bestSheets = sheets
    }
  }

  // 1. Every fixed order × rule (the previous engine's whole search).
  for (const sortStrategy of sortStrategies) {
    const ordered = sortPieces(pieces, sortStrategy)
    for (const heuristic of heuristics) {
      consider(packAllPieces(ordered, sheetWidthMm, sheetHeightMm, kerfMm, heuristic))
    }
  }
  if (!bestSheets) {
    throw new Error('sheet_cut_no_capacity')
  }

  // 2. Previous elimination, then the stronger one.
  const firstBest: WorkingSheet[] = bestSheets
  const oldImproved = tryEliminateLeastUsedSheets(firstBest, piecesByInstanceId, kerfMm)
  if (oldImproved.length < firstBest.length) consider(oldImproved)
  if ((bestSheets as WorkingSheet[]).length > bound) {
    consider(eliminateSheets(bestSheets as WorkingSheet[], piecesByInstanceId, kerfMm))
  }

  // 3. Randomised restarts.
  const random = mulberry32(2024)
  const keys: Array<(piece: ExpandedSheetPiece) => number> = [
    (p) => p.widthMm * p.heightMm,
    (p) => Math.max(p.widthMm, p.heightMm),
    (p) => p.widthMm + p.heightMm,
  ]
  let round = 0
  while ((bestSheets as WorkingSheet[]).length > bound && clock() < deadline) {
    round++
    const key = keys[round % keys.length]!
    const noise = 0.15 + 0.35 * random()
    const ordered = pieces
      .map((piece) => ({ piece, value: key(piece) * (1 + noise * (random() - 0.5)) }))
      .sort((a, b) => b.value - a.value)
      .map((entry) => entry.piece)
    const heuristic = HEURISTICS[Math.floor(random() * HEURISTICS.length)]!
    const packed = packAllPieces(ordered, sheetWidthMm, sheetHeightMm, kerfMm, heuristic)
    if (packed.length > (bestSheets as WorkingSheet[]).length + 1) continue
    consider(eliminateSheets(packed, piecesByInstanceId, kerfMm, 4))
  }

  const finalSheets = bestSheets as WorkingSheet[]
  const output = buildOutput(finalSheets, input, pieces.length)
  output.lowerBoundSheetCount = bound
  output.optimizationStatus = finalSheets.length <= bound ? 'proven_minimum' : 'best_found'
  output.calculationTimeMs = Math.round(clock() - startTime)

  const validation = validateSheetCutResult(input, output)
  if (!validation.isValid) {
    console.error('Resultado do corte de chapas reprovado na validação:', validation.errors)
    throw new Error('invalid_sheet_cutting_result')
  }

  return output
}
