export interface CuttingOrder {
  id: string
  name: string
  plans: CuttingPlan[]
}

export interface CuttingPlan {
  id: string
  materialName: string
  stockLengthMm: number | null
  kerfMm: number | null
  /** Other bar lengths for this plan: more new sizes, and leftovers to use first. Missing in older orders. */
  extraStocks?: PlanStock[]
  /** Prices for the cost and quote, in reais. Missing in older orders. */
  prices?: { stockPrice: number | null; tapePricePerMetre?: number | null; otherCost?: number | null }
  items: CuttingItem[]
  result: CuttingPlanResult | null
  calculationStatus: CalculationStatus
}

/** A bar length the plan may use besides the main one. */
export interface PlanStock {
  id: string
  lengthMm: number | null
  /** How many there are. Leftovers always have a count; new bars leave it empty (as many as needed). */
  quantity: number | null
  kind: StockKind
  /** The saved leftover this row came from, if any. */
  sourceId?: string
}

/** `new`: a whole bar bought for the job. `leftover`: a piece already in the shop, used before new bars. */
export type StockKind = 'new' | 'leftover'

export interface CuttingItem {
  id: string
  /** Optional name, like "travessa". Missing in older orders. */
  name?: string
  lengthMm: number | null
  quantity: number | null
}

export type CalculationStatus = 'not_calculated' | 'calculated' | 'changed' | 'error'

export interface CuttingPlanResult {
  stockLengthMm: number
  kerfMm: number
  requiredStockCount: number
  usedLeftoverCount?: number
  /** True once the person said this plan was cut and the leftover list was updated. */
  leftoversApplied?: boolean
  totalRequestedPieces: number
  bars: CuttingBarResult[]
  optimizationStatus: OptimizationStatus
  calculationTimeMs: number
}

export interface CuttingBarResult {
  barNumber: number
  /** Length of the bar this plan cuts. Missing in older results, where every bar is the plan's main length. */
  stockLengthMm?: number
  /** Whether the bar is new or a leftover from the shop. Missing in older results (new). */
  stockKind?: StockKind
  /** The id of the plan stock it came from (main length: absent). */
  stockId?: string
  pieces: CuttingPieceResult[]
  piecesLengthMm: number
  cutCount: number
  kerfLossMm: number
  consumedLengthMm: number
  leftoverMm: number
}

export interface CuttingPieceResult {
  lengthMm: number
  /** Name typed for this piece, set after the calculation. */
  name?: string
}

export type OptimizationStatus = 'proven_minimum' | 'best_found'

export interface StockOption {
  id: string
  lengthMm: number
  /** null: as many as needed. */
  quantity: number | null
  kind: StockKind
}

export interface OptimizeLinearCutInput {
  stockLengthMm: number
  kerfMm: number
  /** More lengths for this plan (other new sizes and leftovers). Without it the plan uses only stockLengthMm. */
  extraStocks?: StockOption[]
  items: Array<{
    lengthMm: number
    quantity: number
  }>
  timeLimitMs?: number
}

export interface OptimizeLinearCutOutput {
  /** New whole bars needed. Leftovers used are counted apart, in usedLeftoverCount. */
  requiredStockCount: number
  /** Leftover pieces the plan uses (0 or absent when it uses none). */
  usedLeftoverCount?: number
  /** Proven minimum number of bars for this order (no plan can use fewer). */
  lowerBoundStockCount?: number
  bars: CuttingBarResult[]
  optimizationStatus: OptimizationStatus
  calculationTimeMs: number
}
