import { formatMoney } from '../cost/planCost'
import { ChevronLeft, ChevronRight, FileText, Maximize2, ShoppingCart } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { IconButton } from '../../components/ui/IconButton'
import type { OptimizedSheetLayout, OptimizeSheetCutOutput } from '../../domain/sheet-cutting/types'
import { formatMm } from '../../shared/formatters/formatMm'
import { formatAreaM2, formatPercentage } from '../../shared/formatters/formatArea'
import { buildColorMapByKey } from '../../shared/pieceColors'
import { SheetFullscreen } from './SheetFullscreen'
import { describeItem, edgesOf, formatMetres, namesOf, tapeTotals } from './sheetItemInfo'
import { SheetLayoutView } from './SheetLayoutView'

interface SheetCuttingResultProps {
  materialName: string
  result: OptimizeSheetCutOutput
  sheetWidthMm: number
  sheetHeightMm: number
  kerfMm?: number | null
  /** Opens the printed report of the whole order. */
  onOpenReport?: () => void
  onOpenShopList?: () => void
  /** What the plan costs, once a price was typed. */
  costTotal?: number
}

export interface LayoutGroup {
  startSheet: number
  endSheet: number
  layout: OptimizedSheetLayout
}

const MAX_TOTAL_ANIMATION_DELAY_SECONDS = 0.5

function layoutSignature(layout: OptimizedSheetLayout): string {
  return `${layout.stockKind ?? 'new'}:${layout.stockWidthMm ?? ''}x${layout.stockHeightMm ?? ''}|` + layout.placements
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
export function SheetLegend({
  kerfMm,
  edgeMarginMm,
  hasTape = false,
  tapeDiscounted = false,
}: {
  kerfMm?: number | null
  edgeMarginMm?: number
  hasTape?: boolean
  tapeDiscounted?: boolean
}) {
  return (
    <p className="sheet-layout-legend">
      Medidas em largura × altura, como estão na chapa; ↻ é peça girada.
      <span className="sheet-layout-legend__hatch" aria-hidden="true" /> Riscado é sobra.
      {kerfMm ? ` As linhas entre as peças são os cortes de ${formatMm(kerfMm)}.` : ' As linhas entre as peças são os cortes.'}
      {hasTape ? (
        <>
          <span className="sheet-layout-legend__tape" aria-hidden="true" /> Traço escuro na beirada é fita de borda.
          {tapeDiscounted ? ' As medidas do desenho são as de corte, já sem a espessura da fita.' : ''}
        </>
      ) : null}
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
  const w = group.layout.stockWidthMm ?? sheetWidthMm
  const h = group.layout.stockHeightMm ?? sheetHeightMm
  const isLeftover = group.layout.stockKind === 'leftover'
  const otherSize = w !== sheetWidthMm || h !== sheetHeightMm
  const leftoverM2 = Math.max(0, (w * h - group.layout.usedAreaMm2) / 1_000_000)
  const name = isLeftover ? 'SOBRA' : 'CHAPA'
  return (
    <div className="sheet-layout-card__header">
      <div className="sheet-layout-card__heading">
        <span className="sheet-layout-card__title">
          {group.startSheet === group.endSheet
            ? `${name} ${String(group.startSheet).padStart(2, '0')}`
            : `${name}S ${group.startSheet} A ${group.endSheet}`}
          {(isLeftover || otherSize) && (
            <span className="sheet-layout-card__size">
              {' '}
              · {w} × {h} mm
            </span>
          )}
        </span>
        <span className="sheet-layout-card__usage">{formatPercentage(used)} aproveitado</span>
      </div>
      <span className="sheet-layout-card__count">
        {group.layout.placements.length} peças · sobra {formatPercentage(Math.max(0, 100 - used))} ({formatAreaM2(leftoverM2)})
      </span>
    </div>
  )
}

export function SheetCuttingResult({
  materialName,
  result,
  sheetWidthMm,
  sheetHeightMm,
  kerfMm,
  onOpenReport,
  onOpenShopList,
  costTotal,
}: SheetCuttingResultProps) {
  const colorMap = useMemo(() => buildColorMapByKey(result.items, (item) => item.itemId), [result.items])
  const names = useMemo(() => namesOf(result.items), [result.items])
  const edges = useMemo(() => edgesOf(result.items), [result.items])
  const tape = useMemo(() => tapeTotals(result.items), [result.items])
  const groups = useMemo(() => groupIdenticalLayouts(result.sheets), [result.sheets])
  const delayStep = groups.length > 0 ? Math.min(0.04, MAX_TOTAL_ANIMATION_DELAY_SECONDS / groups.length) : 0
  const [current, setCurrent] = useState(0)
  const [fullscreen, setFullscreen] = useState<number | null>(null)
  const stripRef = useRef<HTMLDivElement>(null)

  /** Scrolls the sheet strip to a drawing (on a phone the drawings sit side by side, one per screen). */
  function goTo(index: number) {
    const next = Math.max(0, Math.min(groups.length - 1, index))
    setCurrent(next)
    const strip = stripRef.current
    const item = strip?.children[next] as HTMLElement | undefined
    if (strip && item && strip.scrollWidth > strip.clientWidth) strip.scrollTo?.({ left: item.offsetLeft - strip.offsetLeft, behavior: 'smooth' })
  }

  function handleStripScroll() {
    const strip = stripRef.current
    if (!strip || strip.clientWidth === 0) return
    const index = Math.round(strip.scrollLeft / strip.clientWidth)
    if (index !== current && index >= 0 && index < groups.length) setCurrent(index)
  }

  const group = groups[current]
  const sheetLabel = (g: LayoutGroup) => {
    const name = g.layout.stockKind === 'leftover' ? 'Sobra' : 'Chapa'
    return g.startSheet === g.endSheet ? `${name} ${g.startSheet}` : `${name}s ${g.startSheet} a ${g.endSheet}`
  }
  const leftoversUsed = result.usedLeftoverCount ?? 0
  const sizes = new Set(
    result.sheets.filter((sheet) => sheet.stockKind !== 'leftover').map((sheet) => `${sheet.stockWidthMm ?? sheetWidthMm}x${sheet.stockHeightMm ?? sheetHeightMm}`),
  )
  const mixedNew = result.sheets.some((sheet) => sheet.stockKind !== 'leftover' && (sheet.stockWidthMm ?? sheetWidthMm) !== sheetWidthMm)

  return (
    <div className="plan-result">
      <div className="result-hero">
        <div className="result-hero__main">
          <span className="result-number" data-role="result-count">
            {result.requiredSheetCount}
          </span>
          <span className="result-hero__what">
            {leftoversUsed > 0 || mixedNew
              ? result.requiredSheetCount === 1
                ? 'chapa nova'
                : 'chapas novas'
              : result.requiredSheetCount === 1
                ? 'chapa inteira'
                : 'chapas inteiras'}
            <small>
              {materialName || 'Material sem nome'} · {sizes.size > 1 ? 'vários tamanhos' : `${sheetWidthMm} × ${sheetHeightMm} mm`}
              {leftoversUsed > 0 && ` · mais ${leftoversUsed} ${leftoversUsed === 1 ? 'sobra' : 'sobras'}`}
            </small>
          </span>
        </div>
        <div className="result-hero__stats">
          <span>
            <strong>{formatPercentage(result.utilizationPercentage)}</strong> aproveitado
          </span>
          <span>
            <strong>{result.requestedPieceCount}</strong> peças
          </span>
          {tape.metres > 0 && (
            <span title={`${formatMetres(tape.withTrimMetres)} com 5 cm a mais por lado para o acabamento`}>
              <strong>{formatMetres(tape.metres)}</strong> de fita
            </span>
          )}
          {costTotal !== undefined && (
            <span>
              <strong>{formatMoney(costTotal)}</strong> de custo
            </span>
          )}
        </div>
        {result.utilizationPercentage < 100 && (
          <p className="plan-result__note">
            {result.optimizationStatus === 'proven_minimum'
              ? 'Este é o menor número de chapas possível para estas peças.'
              : 'Melhor plano encontrado dentro do tempo de cálculo.'}
          </p>
        )}
        <div className="result-hero__actions">
          {onOpenReport && (
            <Button variant="primary" icon={<FileText size={18} />} onClick={onOpenReport}>
              Relatório
            </Button>
          )}
          {onOpenShopList ? (
            <>
              <Button variant="secondary" icon={<ShoppingCart size={18} />} onClick={onOpenShopList}>
                Lista p/ loja
              </Button>
              <IconButton icon={<Maximize2 size={20} />} label="Tela cheia" className="result-hero__fullscreen" onClick={() => setFullscreen(current)} />
            </>
          ) : (
            <Button variant="secondary" icon={<Maximize2 size={18} />} onClick={() => setFullscreen(current)}>
              Tela cheia
            </Button>
          )}
        </div>
      </div>

      <div className="sheet-nav" aria-label="Navegar entre as chapas">
        <IconButton icon={<ChevronLeft size={22} />} label="Chapa anterior" onClick={() => goTo(current - 1)} disabled={current === 0} />
        <div className="sheet-nav__label">
          <strong>{group ? sheetLabel(group) : ''}</strong>
          <span>
            {groups.length > 1 ? `Desenho ${current + 1} de ${groups.length}` : 'Único desenho'}
          </span>
        </div>
        <IconButton
          icon={<ChevronRight size={22} />}
          label="Próxima chapa"
          onClick={() => goTo(current + 1)}
          disabled={current >= groups.length - 1}
        />
      </div>

      <div className="sheet-strip" ref={stripRef} onScroll={handleStripScroll}>
        {groups.map((g, index) => (
          <div className="sheet-layout-card sheet-strip__item" key={g.startSheet}>
            <SheetCardHeader group={g} sheetWidthMm={sheetWidthMm} sheetHeightMm={sheetHeightMm} />
            {g.startSheet !== g.endSheet && (
              <p className="sheet-layout-card__note">Todas essas chapas seguem exatamente esta mesma distribuição.</p>
            )}
            <div className="sheet-layout-card__drawing" onClick={() => setFullscreen(index)}>
              <SheetLayoutView
                sheetWidthMm={g.layout.stockWidthMm ?? sheetWidthMm}
                sheetHeightMm={g.layout.stockHeightMm ?? sheetHeightMm}
                placements={g.layout.placements}
                colorMap={colorMap}
                ariaLabel={`Desenho da ${sheetLabel(g).toLowerCase()}. Toque para abrir em tela cheia.`}
                edgeMarginMm={result.edgeMarginMm ?? 0}
                delaySeconds={index * delayStep}
                names={names}
                edges={edges}
              />
            </div>
          </div>
        ))}
      </div>

      <SheetLegend kerfMm={kerfMm} edgeMarginMm={result.edgeMarginMm} hasTape={edges.size > 0} tapeDiscounted={result.items.some((item) => item.finishedWidthMm !== undefined)} />

      <details className="result-details">
        <summary>Medidas e áreas do plano</summary>
        <div className="sheet-item-summary">
          <div className="sheet-item-summary__header">
            <span aria-hidden="true"></span>
            <span>Medida</span>
            <span>Pedidas</span>
            <span>No plano</span>
          </div>
          {result.items.map((item) => (
            <div className="sheet-item-summary__row" key={item.itemId}>
              <span className="sheet-item-summary__swatch" style={{ backgroundColor: colorMap.get(item.itemId) }} />
              <span>{describeItem(item)}</span>
              <span>{item.requestedQuantity}</span>
              <span>{item.placedQuantity}</span>
            </div>
          ))}
        </div>
        <div className="area-grid">
          <div className="area-grid__item">
            <span className="area-grid__label">Área das peças</span>
            <span className="area-grid__value">{formatAreaM2(result.totalPieceAreaM2)}</span>
          </div>
          <div className="area-grid__item">
            <span className="area-grid__label">Área das chapas</span>
            <span className="area-grid__value">{formatAreaM2(result.totalSheetAreaM2)}</span>
          </div>
          <div className="area-grid__item">
            <span className="area-grid__label">Aproveitamento</span>
            <span className="area-grid__value">{formatPercentage(result.utilizationPercentage)}</span>
          </div>
        </div>
      </details>

      {fullscreen !== null && (
        <SheetFullscreen
          groups={groups}
          index={fullscreen}
          onIndexChange={(index) => {
            setFullscreen(index)
            goTo(index)
          }}
          onClose={() => setFullscreen(null)}
          sheetWidthMm={sheetWidthMm}
          sheetHeightMm={sheetHeightMm}
          colorMap={colorMap}
          names={names}
          edges={edges}
          edgeMarginMm={result.edgeMarginMm ?? 0}
          sheetLabel={sheetLabel}
        />
      )}
    </div>
  )
}
