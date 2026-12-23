import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import { SheetCuttingResult } from '../features/sheet-cutting/SheetCuttingResult'

describe('sheet result drawing', () => {
  const result = optimizeSheetCut({
    sheetWidthMm: 1830,
    sheetHeightMm: 2750,
    kerfMm: 4,
    timeLimitMs: 200,
    items: [
      { id: 'a', widthMm: 720, heightMm: 560, quantity: 6, allowRotation: true },
      { id: 'b', widthMm: 400, heightMm: 150, quantity: 5, allowRotation: true },
    ],
  })

  it('shows usage and leftover above each drawing, and explains the hatch and the cut lines', () => {
    const { container } = render(
      <SheetCuttingResult materialName="MDF" result={result} sheetWidthMm={1830} sheetHeightMm={2750} kerfMm={4} />,
    )
    expect(screen.getByText(/Riscado é sobra\. As linhas entre as peças são os cortes de 4/)).toBeTruthy()
    const card = container.querySelector('.sheet-layout-card') as HTMLElement
    const header = card.querySelector('.sheet-layout-card__header') as HTMLElement
    const drawing = card.querySelector('svg') as SVGElement
    expect(header.textContent).toMatch(/aproveitado/)
    expect(header.textContent).toMatch(/sobra/)
    // Header comes before the drawing.
    expect(header.compareDocumentPosition(drawing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // All the space that is not a piece is hatched, and pieces start at the top-left corner.
    expect(drawing.querySelector('[data-testid="sheet-leftover"]')).toBeTruthy()
    const ys = result.sheets[0]!.placements.map((p) => p.yMm)
    expect(Math.min(...ys)).toBe(0)
  })
})
