import type { CuttingOrder } from '../../domain/cutting/types'
import type { SheetCuttingOrder } from '../../domain/sheet-cutting/types'

/** One sticker: what the piece is, its size, where it is cut from. */
export interface PieceLabel {
  key: string
  name: string
  size: string
  material: string
  /** "Chapa 01", "Sobra 02", "Barra 03". */
  source: string
  planNumber: number
}

/** One label per cut piece of the calculated sheet plans, sheet by sheet. */
export function sheetPieceLabels(order: SheetCuttingOrder): PieceLabel[] {
  const labels: PieceLabel[] = []
  order.plans.forEach((plan, planIndex) => {
    const result = plan.calculationStatus === 'calculated' ? plan.result : null
    if (!result) return
    const names = new Map(result.items.filter((item) => item.name).map((item) => [item.itemId, item.name as string]))
    for (const sheet of result.sheets) {
      const source = `${sheet.stockKind === 'leftover' ? 'Sobra' : 'Chapa'} ${String(sheet.sheetNumber).padStart(2, '0')}`
      for (const placement of sheet.placements) {
        labels.push({
          key: `${plan.id}-${sheet.sheetNumber}-${placement.instanceId}`,
          name: names.get(placement.itemId) ?? '',
          size: `${placement.originalWidthMm} × ${placement.originalHeightMm} mm`,
          material: plan.materialName,
          source,
          planNumber: planIndex + 1,
        })
      }
    }
  })
  return labels
}

/** One label per cut piece of the calculated bar plans, bar by bar. */
export function barPieceLabels(order: CuttingOrder): PieceLabel[] {
  const labels: PieceLabel[] = []
  order.plans.forEach((plan, planIndex) => {
    const result = plan.calculationStatus === 'calculated' ? plan.result : null
    if (!result) return
    for (const bar of result.bars) {
      const source = `${bar.stockKind === 'leftover' ? 'Sobra' : 'Barra'} ${String(bar.barNumber).padStart(2, '0')}`
      bar.pieces.forEach((piece, index) => {
        labels.push({
          key: `${plan.id}-${bar.barNumber}-${index}`,
          name: piece.name ?? '',
          size: `${piece.lengthMm} mm`,
          material: plan.materialName,
          source,
          planNumber: planIndex + 1,
        })
      })
    }
  })
  return labels
}
