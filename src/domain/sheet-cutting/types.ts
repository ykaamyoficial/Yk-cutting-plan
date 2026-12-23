/**
 * Duplicated from domain/cutting/types.ts on purpose: the two cutting
 * modules stay isolated (only the generic one-dimensional solver in
 * domain/cutting/engine.ts is shared, for strips of sheets), and this module imports
 * nothing else from domain/cutting.
 */
export type CalculationStatus = 'not_calculated' | 'calculated' | 'changed' | 'error'

export interface SheetCuttingOrder {
  id: string
  name: string
  plans: SheetCuttingPlan[]
}

export interface SheetCuttingItem {
  id: string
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
  items: SheetCuttingItem[]
  result: SheetCuttingResult | null
  calculationStatus: CalculationStatus
}

// ---------------------------------------------------------------------------
// Optimizer contract (optimizeSheetCut) — pure geometry, no UI concerns.
// ---------------------------------------------------------------------------

export interface SheetCutItem {
  id: string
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
  placements: SheetPiecePlacement[]
  usedAreaMm2: number
  utilizationPercentage: number
  freeRectangles: FreeRectangle[]
}

/** Per requested measure (grouped by width×height), how many were requested vs. actually placed. */
export interface SheetItemSummary {
  itemId: string
  widthMm: number
  heightMm: number
  requestedQuantity: number
  placedQuantity: number
}

export interface OptimizeSheetCutInput {
  sheetWidthMm: number
  sheetHeightMm: number
  kerfMm: number
  /** Strip left uncut along all four edges of the sheet, in mm (default 0). */
  edgeMarginMm?: number
  items: SheetCutItem[]
  /** Time budget for the search, in milliseconds. */
  timeLimitMs?: number
}

export interface OptimizeSheetCutOutput {
  requiredSheetCount: number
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
