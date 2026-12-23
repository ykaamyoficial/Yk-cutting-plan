import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import { SheetCuttingResult } from '../features/sheet-cutting/SheetCuttingResult'
import { SheetLayoutView } from '../features/sheet-cutting/SheetLayoutView'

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
    const legend = container.querySelector('.sheet-layout-legend') as HTMLElement
    expect(legend.textContent).toMatch(/largura × altura, como estão na chapa/)
    expect(legend.textContent).toMatch(/Riscado é sobra\. As linhas entre as peças são os cortes de 4/)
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
  it('labels a rotated piece width × height as drawn, marked as rotated', () => {
    const { container } = render(
      <SheetLayoutView
        sheetWidthMm={1200}
        sheetHeightMm={3000}
        colorMap={new Map()}
        ariaLabel="chapa"
        animate={false}
        placements={[
          { instanceId: 'a#0', itemId: 'a', xMm: 0, yMm: 0, widthMm: 700, heightMm: 597, originalWidthMm: 597, originalHeightMm: 700, rotated: true },
          { instanceId: 'b#0', itemId: 'b', xMm: 0, yMm: 600, widthMm: 287, heightMm: 538, originalWidthMm: 287, originalHeightMm: 538, rotated: false },
        ]}
      />,
    )
    const labels = [...container.querySelectorAll('.sheet-layout-view__label')].map((node) => node.textContent)
    expect(labels).toEqual(['700 × 597 ↻', '287 × 538'])
  })
})
