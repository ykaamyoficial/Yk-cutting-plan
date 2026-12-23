/**
 * Duplicated from domain/cutting/types.ts on purpose: the two cutting
 * modules stay isolated (only the generic one-dimensional solver in
 * domain/cutting/engine.ts is shared, for strips of sheets), and this module imports
 * nothing else from domain/cutting.
 */
import type { PieceEdges } from './edgeBanding'

export type CalculationStatus = 'not_calculated' | 'calculated' | 'changed' | 'error'

export interface SheetCuttingOrder {
  id: string
  name: string
  plans: SheetCuttingPlan[]
}

export interface SheetCuttingItem {
  id: string
  /** Optional name, like "lateral" or "porta". Missing in older orders. */
  name?: string
  /** Sides that get edge tape. Missing: none. */
  edges?: PieceEdges
  /** True when the grain must follow the length: the piece never turns. */
  grain?: boolean
  widthMm: number | null
  lengthMm: number | null
  quantity: number | null
}

export interface SheetCuttingPlan {
  id: string
  materialName: string
  sheetWidthMm: number | null
  sheetLengthMm: number | null
  kerfMm: number | null
  /** Strip left uncut along all four edges of the sheet, in mm. Older saved plans lack it: read as 0. */
  edgeMarginMm?: number | null
  allowRotation: boolean
  /** Other sheet sizes for this plan: more new sizes, and leftovers to use first. Missing in older orders. */
  extraStocks?: SheetPlanStock[]
  /** Edge tape thickness in mm (e.g. 0.45, 1 or 2). Missing: not set. */
  edgeTapeMm?: number | null
  /** Cut the pieces smaller by the tape, so they end at the typed size. */
  discountEdgeTape?: boolean
  /** Prices for the cost and quote, in reais. Missing in older orders. */
  prices?: { stockPrice: number | null; tapePricePerMetre?: number | null; otherCost?: number | null }
  items: SheetCuttingItem[]
  result: SheetCuttingResult | null
  calculationStatus: CalculationStatus
}

/** `new`: a whole sheet bought for the job. `leftover`: a piece already in the shop, used before new sheets. */
export type SheetStockKind = 'new' | 'leftover'

/** A sheet size the plan may use besides the main one (as typed, may be incomplete). */
export interface SheetPlanStock {
  id: string
  widthMm: number | null
  lengthMm: number | null
  /** Leftovers always have a count; new sheets leave it empty (as many as needed). */
  quantity: number | null
  kind: SheetStockKind
  /** The saved leftover this row came from, if any. */
  sourceId?: string
}

// ---------------------------------------------------------------------------
// Optimizer contract (optimizeSheetCut) — pure geometry, no UI concerns.
// ---------------------------------------------------------------------------

export interface SheetCutItem {
  id: string
  /** Optional piece name, carried to the result. */
  name?: string
  /** Edge tape and the finished size (before the tape was taken off), carried to the result. */
  edges?: PieceEdges
  finishedWidthMm?: number
  finishedHeightMm?: number
  grain?: boolean
  widthMm: number
  heightMm: number
  quantity: number
  allowRotation: boolean
}

export interface ExpandedSheetPiece {
  instanceId: string
  itemId: string
  widthMm: number
  heightMm: number
  originalWidthMm: number
  originalHeightMm: number
  allowRotation: boolean
}

export interface FreeRectangle {
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
}

/** One placed piece on one sheet, in real (non-kerf-inflated) coordinates. */
export interface SheetPiecePlacement {
  instanceId: string
  itemId: string
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
  originalWidthMm: number
  originalHeightMm: number
  rotated: boolean
}

export interface OptimizedSheetLayout {
  sheetNumber: number
  /** Size of the sheet this layout is cut from. Missing in older results: the plan's main size. */
  stockWidthMm?: number
  stockHeightMm?: number
  /** Missing in older results: a new sheet. */
  stockKind?: SheetStockKind
  /** Id of the plan stock it came from (main size: absent). */
  stockId?: string
  placements: SheetPiecePlacement[]
  usedAreaMm2: number
  utilizationPercentage: number
  freeRectangles: FreeRectangle[]
}

/** Per requested measure (grouped by width×height), how many were requested vs. actually placed. */
export interface SheetItemSummary {
  itemId: string
  name?: string
  edges?: PieceEdges
  finishedWidthMm?: number
  finishedHeightMm?: number
  grain?: boolean
  widthMm: number
  heightMm: number
  requestedQuantity: number
  placedQuantity: number
}

export interface SheetStockOption {
  id: string
  widthMm: number
  heightMm: number
  /** null: as many as needed. */
  quantity: number | null
  kind: SheetStockKind
}

export interface OptimizeSheetCutInput {
  sheetWidthMm: number
  sheetHeightMm: number
  /** More sheet sizes (other new sizes and leftovers). Without it the plan uses only the main size. */
  extraStocks?: SheetStockOption[]
  kerfMm: number
  /** Strip left uncut along all four edges of the sheet, in mm (default 0). */
  edgeMarginMm?: number
  items: SheetCutItem[]
  /** Time budget for the search, in milliseconds. */
  timeLimitMs?: number
}

export interface OptimizeSheetCutOutput {
  /** New whole sheets needed. Leftovers used are counted apart, in usedLeftoverCount. */
  requiredSheetCount: number
  /** Leftover pieces the plan uses (0 or absent when none). */
  usedLeftoverCount?: number
  /** True once the person said this plan was cut and the leftover list was updated. */
  leftoversApplied?: boolean
  /** Proven minimum number of sheets (area and large-piece bounds). */
  lowerBoundSheetCount?: number
  /** proven_minimum when the plan reaches the lower bound. */
  optimizationStatus?: 'proven_minimum' | 'best_found'
  calculationTimeMs?: number
  /** Edge margin the plan was calculated with, in mm (0 or absent: none). */
  edgeMarginMm?: number
  sheets: OptimizedSheetLayout[]
  requestedPieceCount: number
  placedPieceCount: number
  items: SheetItemSummary[]
  totalPieceAreaM2: number
  totalSheetAreaM2: number
  utilizationPercentage: number
}

/** Kept as an alias so existing UI code (result display) reads naturally. */
export type SheetCuttingResult = OptimizeSheetCutOutput
