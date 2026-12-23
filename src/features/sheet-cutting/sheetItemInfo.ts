import { edgesCode, hasEdges, tapeLengthMm, tapedSides, type PieceEdges } from '../../domain/sheet-cutting/edgeBanding'
import type { SheetItemSummary } from '../../domain/sheet-cutting/types'

export function namesOf(items: readonly SheetItemSummary[]): Map<string, string> {
  return new Map(items.filter((item) => item.name).map((item) => [item.itemId, item.name as string]))
}

export function edgesOf(items: readonly SheetItemSummary[]): Map<string, PieceEdges> {
  return new Map(items.filter((item) => hasEdges(item.edges)).map((item) => [item.itemId, item.edges as PieceEdges]))
}

/** Tape for the whole plan, in metres: exact, and with 5 cm more per taped side for trimming. */
export function tapeTotals(items: readonly SheetItemSummary[]): { metres: number; withTrimMetres: number } {
  let mm = 0
  let sides = 0
  for (const item of items) {
    const w = item.finishedWidthMm ?? item.widthMm
    const h = item.finishedHeightMm ?? item.heightMm
    mm += tapeLengthMm(w, h, item.edges) * item.requestedQuantity
    sides += tapedSides(item.edges) * item.requestedQuantity
  }
  return { metres: mm / 1000, withTrimMetres: (mm + sides * 50) / 1000 }
}

/** "650 × 350 mm · Lateral · fita 2C 1L · veio · cortar 648 × 349" for lists and the report. */
export function describeItem(item: SheetItemSummary): string {
  const w = item.finishedWidthMm ?? item.widthMm
  const h = item.finishedHeightMm ?? item.heightMm
  return [
    `${w} × ${h} mm`,
    item.name,
    hasEdges(item.edges) ? `fita ${edgesCode(item.edges)}` : '',
    item.grain ? 'veio' : '',
    item.finishedWidthMm !== undefined ? `cortar ${item.widthMm} × ${item.heightMm}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function formatMetres(value: number): string {
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: value < 10 ? 1 : 0 })} m`
}
