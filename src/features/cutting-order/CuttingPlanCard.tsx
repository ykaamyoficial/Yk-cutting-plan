import { PlanCostSection } from '../cost/PlanCostSection'
import { linearPlanCost, type PlanPrices } from '../cost/planCost'
import { Calculator, ChevronDown } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { ExtraStocksEditor } from '../../leftovers/ExtraStocksEditor'
import { LeftoverActions } from '../../leftovers/LeftoverActions'
import { barOffcuts, usedFromList } from '../../leftovers/leftovers'
import { useSettings } from '../../settings/settings'
import { forwardRef, useRef, useState, type ReactNode } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Menu } from '../../components/ui/Menu'
import { NumberField } from '../../components/ui/NumberField'
import { QuickValues } from '../../components/ui/QuickValues'
import { StatusChip } from '../../components/ui/StatusChip'
import type { CuttingItem, CuttingPlan, PlanStock } from '../../domain/cutting/types'
import { DURATION_NORMAL, EASE_EMPHASIZED } from '../../shared/motion'
import { validatePlan } from '../../domain/cutting/validation'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { CuttingItemsTable } from './CuttingItemsTable'
import { CuttingPlanResult } from './CuttingPlanResult'

interface CuttingPlanCardProps {
  plan: CuttingPlan
  planNumber: number
  isExpanded: boolean
  onToggleExpand: () => void
  onUpdateMaterial: (value: string) => void
  onUpdateStockLength: (value: number | null) => void
  onUpdateKerf: (value: number | null) => void
  onAddItem: () => string
  onUpdateItem: (itemId: string, partial: Partial<Omit<CuttingItem, 'id'>>) => void
  onRemoveItem: (itemId: string) => void
  onCalculate: () => void | Promise<void>
  onRemovePlan: () => void
  /** Premium extras rendered under the material name (saved materials). */
  materialSlot?: ReactNode
  onPasteMeasures?: () => void
  /** The person cut the plan and the leftover list was updated. */
  onLeftoversApplied: () => void
  /** Leftovers to use first and other sizes for this plan. */
  onUpdateExtraStocks: (stocks: PlanStock[]) => void
  onUpdatePrices: (prices: PlanPrices) => void
}

const STOCK_LENGTH_SUGGESTIONS = [
  { label: '6000 mm', value: 6000 },
  { label: '12000 mm', value: 12000 },
]

const KERF_SUGGESTIONS = [
  { label: 'Sem perda (0)', value: 0 },
  { label: 'Serra (3 mm)', value: 3 },
]

function planHasData(plan: CuttingPlan): boolean {
  return (
    plan.materialName.trim() !== '' ||
    plan.stockLengthMm !== null ||
    plan.kerfMm !== null ||
    plan.items.some((item) => item.lengthMm !== null || item.quantity !== null)
  )
}

export const CuttingPlanCard = forwardRef<HTMLElement, CuttingPlanCardProps>(function CuttingPlanCard(
  {
    plan,
    planNumber,
    isExpanded,
    onToggleExpand,
    onUpdateMaterial,
    onUpdateStockLength,
    onUpdateKerf,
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
  },
  ref,
) {
  const cost = linearPlanCost(plan)
  const validation = validatePlan(plan)
  const { settings } = useSettings()
  const calculateLabel = plan.calculationStatus === 'not_calculated' ? 'Calcular plano' : 'Recalcular plano'
  const [isCalculating, setIsCalculating] = useState(false)
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false)
  const [autoFocusItemId, setAutoFocusItemId] = useState<string | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  const measureCount = plan.items.filter((item) => item.lengthMm !== null || item.quantity !== null).length

  function handleCalculateClick() {
    if (isCalculating) return
    setIsCalculating(true)
    // The optimizer runs in a Web Worker, so the page keeps responding while it searches.
    void Promise.resolve(onCalculate()).finally(() => {
      setIsCalculating(false)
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
        <button
          type="button"
          className="plan-card__toggle"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
        >
          <div className="plan-card__heading">
            <span className="plan-card__badge">Plano {planNumber}</span>
            <span className="plan-card__title">{plan.materialName || 'Novo plano de corte'}</span>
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
              <div className="plan-section">
                <p className="plan-section__title">Dados do material</p>
                <div className="material-grid">
                  <div className="field">
                    <span className="field__label">Material</span>
                    <div className="form-control-wrapper">
                      <input
                        type="text"
                        className="form-control"
                        placeholder='Ex.: Cantoneira 2" x 1/4"'
                        value={plan.materialName}
                        data-role="material-input"
                        onChange={(event) => onUpdateMaterial(event.target.value)}
                      />
                    </div>
                    {materialSlot}
                  </div>

                  <div>
                    <NumberField
                      label="Comprimento da barra inteira"
                      unit="mm"
                      min={1}
                      placeholder="Ex.: 6000"
                      value={plan.stockLengthMm}
                      onChange={onUpdateStockLength}
                      error={validation.stockLengthError}
                    />
                    {plan.stockLengthMm === null && (
                      <QuickValues
                        options={STOCK_LENGTH_SUGGESTIONS}
                        onPick={(value) => onUpdateStockLength(value)}
                      />
                    )}
                  </div>

                  <div>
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
                  </div>
                </div>
              </div>

              <div className="plan-section">
                <p className="plan-section__title">Medidas para cortar</p>
                <CuttingItemsTable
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
                <ExtraStocksEditor kind="linear" material={plan.materialName} stocks={plan.extraStocks ?? []} onChange={onUpdateExtraStocks} />
              </details>

              <PlanCostSection
                kind="linear"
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
              {plan.calculationStatus === 'calculated' && plan.result && (
                <>
                  <CuttingPlanResult materialName={plan.materialName} result={plan.result} />
                  <LeftoverActions
                    kind="linear"
                    material={plan.materialName}
                    usedFromList={usedFromList(plan.extraStocks, plan.result.bars.map((bar) => bar.stockId))}
                    offcuts={barOffcuts(plan.result, settings.minLeftoverMm).map((o) => ({ ...o, widthMm: null }))}
                    applied={plan.result.leftoversApplied === true}
                    onApplied={onLeftoversApplied}
                  />
                </>
              )}

              {plan.calculationStatus === 'not_calculated' && (
                <EmptyState
                  icon={<Calculator size={20} />}
                  title="O plano ainda não foi calculado."
                  description='Informe as medidas e clique em "Calcular plano".'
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
