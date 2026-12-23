import { PlanCostSection } from '../cost/PlanCostSection'
import { sheetPlanCost, type PlanPrices } from '../cost/planCost'
import { ChevronDown } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { ExtraStocksEditor } from '../../leftovers/ExtraStocksEditor'
import { LeftoverActions } from '../../leftovers/LeftoverActions'
import { sheetOffcuts, usedFromList } from '../../leftovers/leftovers'
import { useSettings } from '../../settings/settings'
import { forwardRef, useRef, useState, type ReactNode } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Menu } from '../../components/ui/Menu'
import { NumberField } from '../../components/ui/NumberField'
import { QuickValues } from '../../components/ui/QuickValues'
import { StatusChip } from '../../components/ui/StatusChip'
import { Switch } from '../../components/ui/Switch'
import type { SheetCuttingItem, SheetCuttingPlan, SheetPlanStock } from '../../domain/sheet-cutting/types'
import { validateSheetPlan } from '../../domain/sheet-cutting/validation'
import { DURATION_NORMAL, EASE_EMPHASIZED } from '../../shared/motion'
import { SheetCuttingResult } from './SheetCuttingResult'
import { SheetDimensionsFields } from './SheetDimensionsFields'
import { SheetItemsTable } from './SheetItemsTable'

interface SheetCuttingPlanCardProps {
  plan: SheetCuttingPlan
  planNumber: number
  isExpanded: boolean
  onToggleExpand: () => void
  onUpdateMaterial: (value: string) => void
  onUpdateSheetWidth: (value: number | null) => void
  onUpdateSheetLength: (value: number | null) => void
  onUpdateKerf: (value: number | null) => void
  onUpdateEdgeMargin: (value: number | null) => void
  onUpdateAllowRotation: (value: boolean) => void
  onAddItem: () => string
  onUpdateItem: (itemId: string, partial: Partial<Omit<SheetCuttingItem, 'id'>>) => void
  onRemoveItem: (itemId: string) => void
  onCalculate: () => void | Promise<void>
  onRemovePlan: () => void
  /** Premium extras rendered under the material name (saved materials). */
  materialSlot?: ReactNode
  onPasteMeasures?: () => void
  onUpdateEdgeTape: (value: number | null) => void
  onUpdateDiscountEdgeTape: (value: boolean) => void
  /** The person cut the plan and the leftover list was updated. */
  onLeftoversApplied: () => void
  /** Leftovers to use first and other sizes for this plan. */
  onUpdateExtraStocks: (stocks: SheetPlanStock[]) => void
  onUpdatePrices: (prices: PlanPrices) => void
  /** Opens the printed report of the whole order. */
  onOpenReport?: () => void
  onOpenShopList?: () => void
}

const SHEET_SIZE_SUGGESTIONS = [
  { label: '2750 × 1850 (MDF)', value: { width: 1850, length: 2750 } },
  { label: '2440 × 1220', value: { width: 1220, length: 2440 } },
  { label: '3000 × 1200 (aço)', value: { width: 1200, length: 3000 } },
]

const KERF_SUGGESTIONS = [
  { label: 'Sem perda (0)', value: 0 },
  { label: 'Serra (3 mm)', value: 3 },
]

function planHasData(plan: SheetCuttingPlan): boolean {
  return (
    plan.materialName.trim() !== '' ||
    plan.sheetWidthMm !== null ||
    plan.sheetLengthMm !== null ||
    plan.kerfMm !== null ||
    plan.items.some((item) => item.widthMm !== null || item.lengthMm !== null || item.quantity !== null)
  )
}

export const SheetCuttingPlanCard = forwardRef<HTMLElement, SheetCuttingPlanCardProps>(function SheetCuttingPlanCard(
  {
    plan,
    planNumber,
    isExpanded,
    onToggleExpand,
    onUpdateMaterial,
    onUpdateSheetWidth,
    onUpdateSheetLength,
    onUpdateKerf,
    onUpdateEdgeMargin,
    onUpdateAllowRotation,
    onAddItem,
    onUpdateItem,
    onRemoveItem,
    onCalculate,
    onRemovePlan,
    materialSlot,
    onPasteMeasures,
    onUpdateExtraStocks,
    onUpdatePrices,
    onLeftoversApplied,
    onUpdateEdgeTape,
    onUpdateDiscountEdgeTape,
    onOpenReport,
    onOpenShopList,
  },
  ref,
) {
  const cost = sheetPlanCost(plan)
  const validation = validateSheetPlan(plan)
  const { settings } = useSettings()
  const calculateLabel = plan.calculationStatus === 'not_calculated' ? 'Calcular plano de chapa' : 'Recalcular plano de chapa'
  const [isCalculating, setIsCalculating] = useState(false)
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false)
  const [autoFocusItemId, setAutoFocusItemId] = useState<string | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  // The sheet setup folds into one line once it is filled in, so the pieces come first.
  const setupComplete = plan.sheetWidthMm !== null && plan.sheetLengthMm !== null && plan.kerfMm !== null
  const [setupOpen, setSetupOpen] = useState(!setupComplete)
  const showSetup = setupOpen || !setupComplete || Boolean(validation.sheetWidthError || validation.sheetLengthError || validation.kerfError || validation.edgeMarginError)

  const measureCount = plan.items.filter(
    (item) => item.widthMm !== null || item.lengthMm !== null || item.quantity !== null,
  ).length

  function handleCalculateClick() {
    if (isCalculating) return
    setIsCalculating(true)
    // The optimizer runs in a Web Worker, so the page keeps responding while it searches.
    void Promise.resolve(onCalculate()).finally(() => {
      setIsCalculating(false)
      // Bring the answer into view instead of leaving it below the form.
      window.setTimeout(() => resultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 60)
    })
  }

  function handleRequestRemove() {
    if (planHasData(plan)) {
      setConfirmRemoveOpen(true)
      return
    }
    onRemovePlan()
  }

  function handleAddItem() {
    const newItemId = onAddItem()
    setAutoFocusItemId(newItemId)
  }

  return (
    <section className="card plan-card" ref={ref}>
      <header className="plan-card__header">
        <button type="button" className="plan-card__toggle" onClick={onToggleExpand} aria-expanded={isExpanded}>
          <div className="plan-card__heading">
            <span className="plan-card__badge">Plano {planNumber}</span>
            <span className="plan-card__title">{plan.materialName || 'Novo plano de chapa'}</span>
          </div>
          <span className="plan-card__meta">
            <StatusChip status={plan.calculationStatus} />
            <span className="plan-card__subtitle">
              {measureCount > 0 ? `${measureCount} ${measureCount === 1 ? 'medida' : 'medidas'}` : 'Nenhuma medida'}
            </span>
          </span>
        </button>

        <div className="plan-card__header-actions">
          <motion.button
            type="button"
            className="plan-card__chevron"
            onClick={onToggleExpand}
            animate={{ rotate: isExpanded ? 180 : 0 }}
            transition={{ duration: DURATION_NORMAL, ease: EASE_EMPHASIZED }}
            aria-label={isExpanded ? 'Recolher plano' : 'Expandir plano'}
          >
            <ChevronDown size={18} />
          </motion.button>
          <Menu
            ariaLabel={`Opções do plano ${planNumber}`}
            items={[{ label: 'Remover plano', onClick: handleRequestRemove, destructive: true }]}
          />
        </div>
      </header>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            className="plan-card__body-wrapper"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: DURATION_NORMAL, ease: EASE_EMPHASIZED }}
          >
            <div className="plan-card__body">
              {!showSetup ? (
                <button type="button" className="setup-summary" onClick={() => setSetupOpen(true)} aria-expanded={false}>
                  <span className="setup-summary__text">
                    <strong>{plan.materialName || 'Material sem nome'}</strong>
                    <span className="setup-summary__value">
                      Chapa {plan.sheetWidthMm} × {plan.sheetLengthMm} mm · corte {plan.kerfMm} mm
                      {plan.edgeMarginMm ? ` · margem ${plan.edgeMarginMm} mm` : ''}
                      {plan.allowRotation ? ' · peças podem girar' : ' · peças não giram'}
                    {(plan.edgeTapeMm ?? 0) > 0 && ` · fita ${String(plan.edgeTapeMm).replace('.', ',')} mm${plan.discountEdgeTape ? ' descontada' : ''}`}
                    </span>
                  </span>
                  <span className="setup-summary__edit">Alterar</span>
                </button>
              ) : (
                <>
              <div className="plan-section">
                  <p className="plan-section__title">Material</p>
                  <div className="field">
                    <div className="form-control-wrapper">
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Ex.: Chapa galvanizada 3 mm"
                        value={plan.materialName}
                        data-role="material-input"
                        onChange={(event) => onUpdateMaterial(event.target.value)}
                      />
                    </div>
                    {materialSlot}
                  </div>
                </div>
              <div className="plan-section">
                <p className="plan-section__title">Tamanho da chapa inteira</p>
                <SheetDimensionsFields
                  widthMm={plan.sheetWidthMm}
                  lengthMm={plan.sheetLengthMm}
                  onWidthChange={onUpdateSheetWidth}
                  onLengthChange={onUpdateSheetLength}
                  widthError={validation.sheetWidthError}
                  lengthError={validation.sheetLengthError}
                />
                {plan.sheetWidthMm === null && plan.sheetLengthMm === null && (
                  <QuickValues
                    label="Tamanhos comuns:"
                    options={SHEET_SIZE_SUGGESTIONS}
                    onPick={(size) => {
                      onUpdateSheetWidth(size.width)
                      onUpdateSheetLength(size.length)
                    }}
                  />
                )}
                <NumberField
                  label="Espessura do corte"
                  unit="mm"
                  min={0}
                  placeholder="Ex.: 3"
                  value={plan.kerfMm}
                  onChange={onUpdateKerf}
                  error={validation.kerfError}
                />
                {plan.kerfMm === null && (
                  <QuickValues options={KERF_SUGGESTIONS} onPick={(value) => onUpdateKerf(value)} />
                )}
                <NumberField
                  label="Margem em cada borda"
                  unit="mm"
                  min={0}
                  placeholder="0 (sem margem)"
                  value={plan.edgeMarginMm ?? null}
                  onChange={onUpdateEdgeMargin}
                  error={validation.edgeMarginError}
                />
                <Switch
                  id={`allow-rotation-${plan.id}`}
                  checked={plan.allowRotation}
                  onChange={onUpdateAllowRotation}
                  label="Permitir girar as peças em 90°"
                />
                <NumberField
                  label="Espessura da fita de borda"
                  unit="mm"
                  min={0}
                  placeholder="Ex.: 1"
                  decimal
                  value={plan.edgeTapeMm ?? null}
                  onChange={onUpdateEdgeTape}
                />
                {(plan.edgeTapeMm ?? 0) > 0 && (
                  <Switch
                    id={`discount-tape-${plan.id}`}
                    checked={plan.discountEdgeTape === true}
                    onChange={onUpdateDiscountEdgeTape}
                    label="Descontar a fita da medida da peça"
                  />
                )}
              </div>
                </>
              )}

              <div className="plan-section">
                <p className="plan-section__title">Medidas das peças</p>
                <SheetItemsTable
                  items={plan.items}
                  itemErrors={validation.itemErrors}
                  autoFocusItemId={autoFocusItemId}
                  onAutoFocusHandled={() => setAutoFocusItemId(null)}
                  onUpdateItem={onUpdateItem}
                  onRemoveItem={onRemoveItem}
                  onAddItem={handleAddItem}
                  onPasteMeasures={onPasteMeasures}
                />
                {validation.planError && planHasData(plan) && <Alert tone="warning">{validation.planError}</Alert>}
              </div>

              <details className="plan-section plan-section--details" open={(plan.extraStocks?.length ?? 0) > 0 || undefined}>
                <summary className="plan-section__title">
                  Sobras e outros tamanhos
                  {(plan.extraStocks?.length ?? 0) > 0 && <span className="plan-section__count">{plan.extraStocks?.length}</span>}
                </summary>
                <ExtraStocksEditor kind="sheet" material={plan.materialName} stocks={plan.extraStocks ?? []} onChange={onUpdateExtraStocks} />
              </details>

              <PlanCostSection
                kind="sheet"
                prices={plan.prices}
                cost={cost}
                calculated={plan.calculationStatus === 'calculated'}
                onChange={onUpdatePrices}
              />

              <div className="plan-card__actions plan-card__actions--sticky">
                <Button
                  variant="primary"
                  onClick={handleCalculateClick}
                  disabled={!validation.isValid || isCalculating}
                  loading={isCalculating}
                  loadingLabel="Calculando..."
                >
                  {calculateLabel}
                </Button>
              </div>

              {plan.calculationStatus === 'changed' && (
                <Alert tone="warning">Os dados foram alterados. Calcule novamente este plano.</Alert>
              )}

              {plan.calculationStatus === 'error' && (
                <Alert tone="danger">
                  Não foi possível gerar um plano de corte válido. Revise os dados e tente novamente.
                </Alert>
              )}

              <div ref={resultRef} className="plan-card__result-anchor" />
              {plan.calculationStatus === 'calculated' && plan.result && plan.sheetWidthMm && plan.sheetLengthMm && (
                <SheetCuttingResult
                  onOpenReport={onOpenReport}
                  onOpenShopList={onOpenShopList}
                  costTotal={cost?.total}
                  materialName={plan.materialName}
                  result={plan.result}
                  sheetWidthMm={plan.sheetWidthMm}
                  sheetHeightMm={plan.sheetLengthMm}
                  kerfMm={plan.kerfMm}
                />
              )}
              {plan.calculationStatus === 'calculated' && plan.result && plan.sheetWidthMm && plan.sheetLengthMm && (
                <LeftoverActions
                  kind="sheet"
                  material={plan.materialName}
                  usedFromList={usedFromList(plan.extraStocks, plan.result.sheets.map((sheet) => sheet.stockId))}
                  offcuts={sheetOffcuts(plan.result, plan.sheetWidthMm, plan.sheetLengthMm, plan.kerfMm ?? 0, settings.minLeftoverMm)}
                  applied={plan.result.leftoversApplied === true}
                  onApplied={onLeftoversApplied}
                />
              )}

            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={confirmRemoveOpen}
        title="Remover este plano?"
        description="As medidas e o resultado deste plano serão removidos."
        confirmLabel="Remover plano"
        destructive
        onConfirm={() => {
          setConfirmRemoveOpen(false)
          onRemovePlan()
        }}
        onCancel={() => setConfirmRemoveOpen(false)}
      />
    </section>
  )
})
