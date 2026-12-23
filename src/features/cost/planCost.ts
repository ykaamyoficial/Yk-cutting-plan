import type { CuttingPlan } from '../../domain/cutting/types'
import type { SheetCuttingPlan } from '../../domain/sheet-cutting/types'
import { tapeTotals } from '../sheet-cutting/sheetItemInfo'

/** Prices typed for a plan, in reais. Missing in older orders. */
export interface PlanPrices {
  /** Price of one whole sheet (main size) or one whole bar (main length). */
  stockPrice: number | null
  /** Edge tape, per metre (sheets only). */
  tapePricePerMetre?: number | null
  /** Cutting service and anything else for this material, as one amount. */
  otherCost?: number | null
}

export interface PlanCost {
  /** New stock bought, by size: other sizes priced by area (sheets) or length (bars) of the main one. */
  stock: { label: string; quantity: number; unitPrice: number; total: number }[]
  materialTotal: number
  tapeMetres: number
  tapeTotal: number
  otherTotal: number
  total: number
  /** Share of the material bought that ends up as offcut or sawdust, in reais. */
  wasteTotal: number
  /** Leftovers from the shop used: no cost. */
  leftoversUsed: number
  /** True when no price was typed: nothing to show. */
  empty: boolean
}

const fmt = (mm: number) => mm.toLocaleString('pt-BR')
const round2 = (value: number) => Math.round(value * 100) / 100

function hasPrice(prices: PlanPrices | undefined): prices is PlanPrices {
  return !!prices && ((prices.stockPrice ?? 0) > 0 || (prices.tapePricePerMetre ?? 0) > 0 || (prices.otherCost ?? 0) > 0)
}

export function sheetPlanCost(plan: SheetCuttingPlan & { prices?: PlanPrices }): PlanCost | null {
  const result = plan.calculationStatus === 'calculated' ? plan.result : null
  if (!result || !plan.sheetWidthMm || !plan.sheetLengthMm || !hasPrice(plan.prices)) return null
  const price = plan.prices.stockPrice ?? 0
  const mainArea = plan.sheetWidthMm * plan.sheetLengthMm
  const bySize = new Map<string, PlanCost['stock'][number]>()
  let waste = 0
  for (const sheet of result.sheets) {
    if (sheet.stockKind === 'leftover') continue
    const w = sheet.stockWidthMm ?? plan.sheetWidthMm
    const h = sheet.stockHeightMm ?? plan.sheetLengthMm
    const unitPrice = round2((price * w * h) / mainArea)
    const key = `${w}x${h}`
    const line = bySize.get(key) ?? { label: `Chapa ${fmt(w)} × ${fmt(h)} mm`, quantity: 0, unitPrice, total: 0 }
    line.quantity += 1
    line.total = round2(line.quantity * unitPrice)
    bySize.set(key, line)
    waste += unitPrice * Math.max(0, 1 - sheet.usedAreaMm2 / (w * h))
  }
  const stock = [...bySize.values()]
  const materialTotal = round2(stock.reduce((sum, line) => sum + line.total, 0))
  const tapeMetres = tapeTotals(result.items).withTrimMetres
  const tapeTotal = round2(tapeMetres * (plan.prices.tapePricePerMetre ?? 0))
  const otherTotal = round2(plan.prices.otherCost ?? 0)
  return {
    stock,
    materialTotal,
    tapeMetres,
    tapeTotal,
    otherTotal,
    total: round2(materialTotal + tapeTotal + otherTotal),
    wasteTotal: round2(waste),
    leftoversUsed: result.sheets.length - result.sheets.filter((sheet) => sheet.stockKind !== 'leftover').length,
    empty: false,
  }
}

export function linearPlanCost(plan: CuttingPlan & { prices?: PlanPrices }): PlanCost | null {
  const result = plan.calculationStatus === 'calculated' ? plan.result : null
  if (!result || !hasPrice(plan.prices)) return null
  const price = plan.prices.stockPrice ?? 0
  const mainLength = result.stockLengthMm
  const byLength = new Map<number, PlanCost['stock'][number]>()
  let waste = 0
  for (const bar of result.bars) {
    if (bar.stockKind === 'leftover') continue
    const length = bar.stockLengthMm ?? mainLength
    const unitPrice = round2((price * length) / mainLength)
    const line = byLength.get(length) ?? { label: `Barra ${fmt(length)} mm`, quantity: 0, unitPrice, total: 0 }
    line.quantity += 1
    line.total = round2(line.quantity * unitPrice)
    byLength.set(length, line)
    waste += unitPrice * Math.max(0, 1 - bar.piecesLengthMm / length)
  }
  const stock = [...byLength.values()]
  const materialTotal = round2(stock.reduce((sum, line) => sum + line.total, 0))
  const otherTotal = round2(plan.prices.otherCost ?? 0)
  return {
    stock,
    materialTotal,
    tapeMetres: 0,
    tapeTotal: 0,
    otherTotal,
    total: round2(materialTotal + otherTotal),
    wasteTotal: round2(waste),
    leftoversUsed: result.bars.filter((bar) => bar.stockKind === 'leftover').length,
    empty: false,
  }
}

export function formatMoney(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
