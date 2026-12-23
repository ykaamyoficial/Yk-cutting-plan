import { useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import type { OptimizedSheetLayout, OptimizeSheetCutOutput } from '../../domain/sheet-cutting/types'
import { formatMm } from '../../shared/formatters/formatMm'
import { formatAreaM2, formatPercentage } from '../../shared/formatters/formatArea'
import { buildColorMapByKey } from '../../shared/pieceColors'
import { SheetLayoutView } from './SheetLayoutView'

interface SheetCuttingResultProps {
  materialName: string
  result: OptimizeSheetCutOutput
  sheetWidthMm: number
  sheetHeightMm: number
  kerfMm?: number | null
}

export interface LayoutGroup {
  startSheet: number
  endSheet: number
  layout: OptimizedSheetLayout
}

const INITIAL_VISIBLE_GROUPS = 10
const MAX_TOTAL_ANIMATION_DELAY_SECONDS = 0.5

function layoutSignature(layout: OptimizedSheetLayout): string {
  return layout.placements
    .map((p) => `${p.itemId}:${p.xMm}:${p.yMm}:${p.widthMm}:${p.heightMm}`)
    .sort()
    .join('|')
}

/** Groups consecutive sheets that pack out identically, so a plan with one uniform measure shows a single representative drawing instead of one per sheet. */
function groupIdenticalLayouts(layouts: readonly OptimizedSheetLayout[]): LayoutGroup[] {
  const groups: LayoutGroup[] = []
  for (const layout of layouts) {
    const signature = layoutSignature(layout)
    const last = groups[groups.length - 1]
    if (last && layoutSignature(last.layout) === signature) {
      last.endSheet = layout.sheetNumber
    } else {
      groups.push({ startSheet: layout.sheetNumber, endSheet: layout.sheetNumber, layout })
    }
  }
  return groups
}

/** How to read the sheet drawings: measure order, rotated pieces, leftover and cut lines. */
export function SheetLegend({ kerfMm, edgeMarginMm }: { kerfMm?: number | null; edgeMarginMm?: number }) {
  return (
    <p className="sheet-layout-legend">
      Medidas em largura × altura, como estão na chapa; ↻ é peça girada.
      <span className="sheet-layout-legend__hatch" aria-hidden="true" /> Riscado é sobra.
      {kerfMm ? ` As linhas entre as peças são os cortes de ${formatMm(kerfMm)}.` : ' As linhas entre as peças são os cortes.'}
      {edgeMarginMm ? (
        <>
          <span className="sheet-layout-legend__margin" aria-hidden="true" /> Faixa escura é a margem de {formatMm(edgeMarginMm)} em
          cada borda.
        </>
      ) : null}
    </p>
  )
}

/** Sheet name, how much of it the pieces use and how much is left, above the drawing. */
export function SheetCardHeader({
  group,
  sheetWidthMm,
  sheetHeightMm,
}: {
  group: LayoutGroup
  sheetWidthMm: number
  sheetHeightMm: number
}) {
  const used = group.layout.utilizationPercentage
  const leftoverM2 = Math.max(0, (sheetWidthMm * sheetHeightMm - group.layout.usedAreaMm2) / 1_000_000)
  return (
    <div className="sheet-layout-card__header">
      <div className="sheet-layout-card__heading">
        <span className="sheet-layout-card__title">
          {group.startSheet === group.endSheet
            ? `CHAPA ${String(group.startSheet).padStart(2, '0')}`
            : `CHAPAS ${group.startSheet} A ${group.endSheet}`}
        </span>
        <span className="sheet-layout-card__usage">{formatPercentage(used)} aproveitado</span>
      </div>
      <span className="sheet-layout-card__count">
        {group.layout.placements.length} peças · sobra {formatPercentage(Math.max(0, 100 - used))} ({formatAreaM2(leftoverM2)})
      </span>
    </div>
  )
}

export function SheetCuttingResult({ materialName, result, sheetWidthMm, sheetHeightMm, kerfMm }: SheetCuttingResultProps) {
  const [visibleGroupCount, setVisibleGroupCount] = useState(INITIAL_VISIBLE_GROUPS)

  const colorMap = useMemo(() => buildColorMapByKey(result.items, (item) => item.itemId), [result.items])
  const groups = useMemo(() => groupIdenticalLayouts(result.sheets), [result.sheets])
  const visibleGroups = groups.slice(0, visibleGroupCount)
  const remainingGroups = groups.length - visibleGroups.length
  const delayStep = groups.length > 0 ? Math.min(0.04, MAX_TOTAL_ANIMATION_DELAY_SECONDS / groups.length) : 0

  return (
    <div className="plan-result">
      <p className="plan-result__title">{materialName || 'Material sem nome'}</p>

      <div className="result-summary">
        <div className="result-summary__stat result-summary__stat--primary">
          <span className="result-number">{result.requiredSheetCount}</span>
          <span className="result-summary__label">Chapas inteiras necessárias</span>
        </div>
        <div className="result-summary__stat">
          <span className="result-summary__value">
            {formatMm(sheetWidthMm)} × {formatMm(sheetHeightMm)}
          </span>
          <span className="result-summary__label">Tamanho da chapa</span>
        </div>
        <div className="result-summary__stat">
          <span className="result-summary__value">{result.requestedPieceCount}</span>
          <span className="result-summary__label">Peças solicitadas</span>
        </div>
      </div>

      {result.utilizationPercentage < 100 && (
        <p className="plan-result__note">
          {result.optimizationStatus === 'proven_minimum'
            ? 'Este é o menor número de chapas possível para estas peças.'
            : 'Melhor plano encontrado dentro do tempo de cálculo.'}
        </p>
      )}

      <div className="plan-section">
        <p className="plan-section__title">Medidas do plano</p>
        <div className="sheet-item-summary">
          <div className="sheet-item-summary__header">
            <span aria-hidden="true"></span>
            <span>Medida</span>
            <span>Solicitadas</span>
            <span>Distribuídas</span>
          </div>
          {result.items.map((item) => (
            <div className="sheet-item-summary__row" key={item.itemId}>
              <span className="sheet-item-summary__swatch" style={{ backgroundColor: colorMap.get(item.itemId) }} />
              <span>
                {item.widthMm} × {item.heightMm} mm
              </span>
              <span>{item.requestedQuantity}</span>
              <span>{item.placedQuantity}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="plan-section">
        <p className="plan-section__title">Área e aproveitamento</p>
        <div className="area-grid">
          <div className="area-grid__item">
            <span className="area-grid__label">Área total das peças</span>
            <span className="area-grid__value">{formatAreaM2(result.totalPieceAreaM2)}</span>
          </div>
          <div className="area-grid__item">
            <span className="area-grid__label">Área total das chapas utilizadas</span>
            <span className="area-grid__value">{formatAreaM2(result.totalSheetAreaM2)}</span>
          </div>
          <div className="area-grid__item">
            <span className="area-grid__label">Aproveitamento da área</span>
            <span className="area-grid__value">{formatPercentage(result.utilizationPercentage)}</span>
          </div>
        </div>
      </div>

      <div className="plan-result__bars">
        <SheetLegend kerfMm={kerfMm} edgeMarginMm={result.edgeMarginMm} />
        {visibleGroups.map((group, index) => (
          <div className="sheet-layout-card" key={group.startSheet}>
            <SheetCardHeader group={group} sheetWidthMm={sheetWidthMm} sheetHeightMm={sheetHeightMm} />
            {group.startSheet !== group.endSheet && (
              <p className="sheet-layout-card__note">Todas essas chapas seguem exatamente esta mesma distribuição.</p>
            )}
            <SheetLayoutView
              sheetWidthMm={sheetWidthMm}
              sheetHeightMm={sheetHeightMm}
              placements={group.layout.placements}
              colorMap={colorMap}
              ariaLabel={`Desenho da chapa ${group.startSheet}`}
              edgeMarginMm={result.edgeMarginMm ?? 0}
              delaySeconds={index * delayStep}
            />
          </div>
        ))}
      </div>

      {remainingGroups > 0 && (
        <Button variant="secondary" onClick={() => setVisibleGroupCount((count) => count + INITIAL_VISIBLE_GROUPS)}>
          Mostrar mais chapas ({remainingGroups} restantes)
        </Button>
      )}
    </div>
  )
}
