import type { SheetPiecePlacement } from '../../domain/sheet-cutting/types'

/** Average glyph width of the label font, as a share of the font size. */
const GLYPH_WIDTH = 0.62

export type LabelPlan =
  | { mode: 'horizontal' | 'vertical'; text: string; fontSizeMm: number }
  | { mode: 'number'; text: string; fontSizeMm: number }

/** Measure as drawn on the sheet: width × height, ↻ when the piece is rotated. */
export function drawnMeasure(placement: SheetPiecePlacement): string {
  return `${placement.widthMm} × ${placement.heightMm}${placement.rotated ? ' ↻' : ''}`
}

/** Decides how each piece is named on the drawing, and numbers the measures that do not fit as text. */
export function planLabels(
  placements: readonly SheetPiecePlacement[],
  sheetWidthMm: number,
  sheetHeightMm: number,
): { labels: LabelPlan[]; numbered: Array<{ number: number; measure: string; itemId: string }> } {
  const sheetSide = Math.max(sheetWidthMm, sheetHeightMm)
  const maxFont = sheetSide / 22
  const minFont = sheetSide / 75
  const numbers = new Map<string, number>()
  const numbered: Array<{ number: number; measure: string; itemId: string }> = []
  const fit = (along: number, across: number, text: string) =>
    Math.min((along * 0.86) / (text.length * GLYPH_WIDTH), across * 0.42, maxFont)
  const labels = placements.map((placement): LabelPlan => {
    const text = drawnMeasure(placement)
    const horizontal = fit(placement.widthMm, placement.heightMm, text)
    if (horizontal >= minFont) return { mode: 'horizontal', text, fontSizeMm: horizontal }
    const vertical = fit(placement.heightMm, placement.widthMm, text)
    if (vertical >= minFont) return { mode: 'vertical', text, fontSizeMm: vertical }
    let number = numbers.get(text)
    if (number === undefined) {
      number = numbers.size + 1
      numbers.set(text, number)
      numbered.push({ number, measure: text, itemId: placement.itemId })
    }
    const label = String(number)
    const size = Math.min(placement.widthMm / (label.length * GLYPH_WIDTH + 0.3), placement.heightMm * 0.7, maxFont)
    return { mode: 'number', text: label, fontSizeMm: Math.max(size, 1) }
  })
  return { labels, numbered }
}

