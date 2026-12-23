import { readSettings } from '../../settings/settings'
import { describeItem, edgesOf, formatMetres, namesOf, tapeTotals } from './sheetItemInfo'
import type { OptimizedSheetLayout, SheetCuttingOrder } from '../../domain/sheet-cutting/types'
import { formatMm } from '../../shared/formatters/formatMm'
import { formatAreaM2, formatPercentage } from '../../shared/formatters/formatArea'
import { buildColorMapByKey } from '../../shared/pieceColors'
import { SheetLegend } from './SheetCuttingResult'
import { SheetLayoutView } from './SheetLayoutView'

interface SheetCuttingReportProps {
  order: SheetCuttingOrder
}

interface LayoutGroup {
  startSheet: number
  endSheet: number
  layout: OptimizedSheetLayout
}

function layoutSignature(layout: OptimizedSheetLayout): string {
  return `${layout.stockKind ?? 'new'}:${layout.stockWidthMm ?? ''}x${layout.stockHeightMm ?? ''}|` + layout.placements
    .map((p) => `${p.itemId}:${p.xMm}:${p.yMm}:${p.widthMm}:${p.heightMm}`)
    .sort()
    .join('|')
}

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

function formatToday(): string {
  return new Date().toLocaleDateString('pt-BR')
}

export function SheetCuttingReport({ order }: SheetCuttingReportProps) {
  const companyName = readSettings().companyName.trim()
  const calculatedPlans = order.plans.filter(
    (plan) => plan.calculationStatus === 'calculated' && plan.result !== null && plan.sheetWidthMm && plan.sheetLengthMm,
  )

  return (
    <div className="report">
      <header className="report__header">
        {companyName && <p className="report__company">{companyName}</p>}
        <h1>RELATÓRIO DE CORTE DE CHAPAS</h1>
        {order.name && <p>Ordem: {order.name}</p>}
        <p>Data: {formatToday()}</p>
      </header>

      <section className="report__summary">
        <h2>RESUMO DOS MATERIAIS</h2>
        {calculatedPlans.map((plan) => (
          <div className="report__summary-item" key={plan.id}>
            <p className="report__summary-material">{plan.materialName || 'Material sem nome'}</p>
            <p>
              {plan.result?.requiredSheetCount} chapas inteiras de {formatMm(plan.sheetWidthMm ?? 0)} ×{' '}
              {formatMm(plan.sheetLengthMm ?? 0)}
              {(plan.result?.usedLeftoverCount ?? 0) > 0 && ` + ${plan.result?.usedLeftoverCount} sobras`}
            </p>
          </div>
        ))}
      </section>

      {calculatedPlans.map((plan, planIndex) => {
        const result = plan.result
        const sheetWidthMm = plan.sheetWidthMm
        const sheetHeightMm = plan.sheetLengthMm
        if (!result || !sheetWidthMm || !sheetHeightMm) return null

        const colorMap = buildColorMapByKey(result.items, (item) => item.itemId)
        const groups = groupIdenticalLayouts(result.sheets)

        return (
          <section className="report__plan" key={plan.id}>
            <h2>
              PLANO {planIndex + 1} — {(plan.materialName || 'MATERIAL SEM NOME').toUpperCase()}
            </h2>
            <div className="report__plan-meta">
              <p>
                Chapa inteira: {formatMm(sheetWidthMm)} × {formatMm(sheetHeightMm)}
              </p>
              <p>Espessura do corte: {formatMm(plan.kerfMm ?? 0)}</p>
              <p>Margem em cada borda: {result.edgeMarginMm ? formatMm(result.edgeMarginMm) : 'sem margem'}</p>
              <p>Quantidade solicitada: {result.requestedPieceCount}</p>
              <p>Chapas necessárias: {result.requiredSheetCount}</p>
              {(result.usedLeftoverCount ?? 0) > 0 && <p>Sobras usadas: {result.usedLeftoverCount}</p>}
              {tapeTotals(result.items).metres > 0 && (
                <p>
                  Fita de borda: {formatMetres(tapeTotals(result.items).metres)} ({formatMetres(tapeTotals(result.items).withTrimMetres)} com 5 cm a mais por
                  lado){plan.edgeTapeMm ? `, ${String(plan.edgeTapeMm).replace('.', ',')} mm${plan.discountEdgeTape ? ', descontada da peça' : ''}` : ''}
                </p>
              )}
              <p>Rotação permitida: {plan.allowRotation ? 'sim' : 'não'}</p>
            </div>

            <table className="report__table">
              <thead>
                <tr>
                  <th>Medida</th>
                  <th>Solicitadas</th>
                  <th>Distribuídas</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.itemId} className="report__table-row">
                    <td>
                      {describeItem(item)}
                    </td>
                    <td>{item.requestedQuantity}</td>
                    <td>{item.placedQuantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <table className="report__table">
              <thead>
                <tr>
                  <th>Chapa</th>
                  <th>Quantidade de peças</th>
                  <th>Aproveitamento</th>
                </tr>
              </thead>
              <tbody>
                {result.sheets.map((layout) => (
                  <tr key={layout.sheetNumber} className="report__table-row">
                    <td>
                      {String(layout.sheetNumber).padStart(2, '0')}
                      {layout.stockKind === 'leftover' && ` · sobra ${layout.stockWidthMm} × ${layout.stockHeightMm}`}
                    </td>
                    <td>{layout.placements.length}</td>
                    <td>{formatPercentage(layout.utilizationPercentage)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="report__sheet-area">
              <p>Área total das peças: {formatAreaM2(result.totalPieceAreaM2)}</p>
              <p>Área total das chapas utilizadas: {formatAreaM2(result.totalSheetAreaM2)}</p>
              <p>Aproveitamento da área: {formatPercentage(result.utilizationPercentage)}</p>
            </div>

            <SheetLegend kerfMm={plan.kerfMm} edgeMarginMm={result.edgeMarginMm} hasTape={edgesOf(result.items).size > 0} tapeDiscounted={result.items.some((item) => item.finishedWidthMm !== undefined)} />
            <div className="report__sheet-drawings">
              {groups.map((group) => (
                <div className="sheet-layout-card" key={group.startSheet}>
                  <div className="sheet-layout-card__header">
                    <span className="sheet-layout-card__title">
                      {group.startSheet === group.endSheet
                        ? `${group.layout.stockKind === 'leftover' ? 'SOBRA' : 'CHAPA'} ${String(group.startSheet).padStart(2, '0')}`
                        : `${group.layout.stockKind === 'leftover' ? 'SOBRAS' : 'CHAPAS'} ${group.startSheet} A ${group.endSheet}`}
                      {(group.layout.stockWidthMm ?? sheetWidthMm) !== sheetWidthMm || (group.layout.stockHeightMm ?? sheetHeightMm) !== sheetHeightMm
                        ? ` · ${group.layout.stockWidthMm} × ${group.layout.stockHeightMm} mm`
                        : ''}
                    </span>
                    <span className="sheet-layout-card__count">
                      {group.layout.placements.length} peças · {formatPercentage(group.layout.utilizationPercentage)} aproveitado
                    </span>
                  </div>
                  <SheetLayoutView
                    sheetWidthMm={group.layout.stockWidthMm ?? sheetWidthMm}
                    sheetHeightMm={group.layout.stockHeightMm ?? sheetHeightMm}
                    placements={group.layout.placements}
                    colorMap={colorMap}
                    ariaLabel={`Desenho da chapa ${group.startSheet}`}
                    edgeMarginMm={result.edgeMarginMm ?? 0}
                    animate={false}
                    names={namesOf(result.items)}
                    edges={edgesOf(result.items)}
                  />
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
