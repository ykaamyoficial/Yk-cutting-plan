import { Cloud, Crown, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePersistentState } from '../shared/hooks/usePersistentState'
import { Button } from '../components/ui/Button'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { CuttingPlanCard } from '../features/cutting-order/CuttingPlanCard'
import { CuttingReportModal } from '../features/cutting-order/CuttingReportModal'
import { OrderHeader } from '../features/cutting-order/OrderHeader'
import { useCuttingOrder } from '../features/cutting-order/useCuttingOrder'
import { SheetCuttingPlanCard } from '../features/sheet-cutting/SheetCuttingPlanCard'
import { SheetCuttingReportModal } from '../features/sheet-cutting/SheetCuttingReportModal'
import { useSheetCuttingOrder } from '../features/sheet-cutting/useSheetCuttingOrder'
import type { CuttingOrder } from '../domain/cutting/types'
import type { SheetCuttingOrder } from '../domain/sheet-cutting/types'
import { isOrderLike } from '../shared/hooks/usePersistentState'
import { MaterialPicker } from '../premium/MaterialPicker'
import { PasteMeasuresModal } from '../premium/PasteMeasuresModal'
import { PremiumModal } from '../premium/PremiumModal'
import { PremiumProvider } from '../premium/PremiumContext'
import { usePremium } from '../premium/premiumState'
import { SavedOrdersModal } from '../premium/SavedOrdersModal'
import '../styles/tokens.css'
import '../styles/global.css'
import '../styles/components.css'
import '../styles/animations.css'
import '../styles/print.css'

type PlanType = 'linear' | 'sheet'

const PLAN_TYPE_OPTIONS: Array<{ value: PlanType; label: string }> = [
  { value: 'linear', label: 'Corte linear' },
  { value: 'sheet', label: 'Corte de chapas' },
]

function isCuttingOrder(value: unknown): value is CuttingOrder {
  return isOrderLike(value)
}

function isSheetCuttingOrder(value: unknown): value is SheetCuttingOrder {
  return isOrderLike(value)
}

function App() {
  const [isPremiumOpen, setIsPremiumOpen] = useState(false)
  const openPremium = useCallback(() => setIsPremiumOpen(true), [])

  return (
    <PremiumProvider onOpenPremium={openPremium}>
      <AppContent />
      <PremiumModal open={isPremiumOpen} onClose={() => setIsPremiumOpen(false)} />
    </PremiumProvider>
  )
}

function AppContent() {
  const premium = usePremium()
  const linear = useCuttingOrder()
  const sheet = useSheetCuttingOrder()

  const [orderName, setOrderName] = usePersistentState<string>(
    'order-name',
    () => '',
    (value): value is string => typeof value === 'string',
  )
  const [activeTab, setActiveTab] = usePersistentState<PlanType>(
    'active-tab',
    () => 'linear',
    (value): value is PlanType => value === 'linear' || value === 'sheet',
  )
  const [collapsedPlanIds, setCollapsedPlanIds] = useState<Set<string>>(() => new Set())
  const [isReportOpen, setIsReportOpen] = useState(false)
  const [focusPlanId, setFocusPlanId] = useState<string | null>(null)
  const planElementsRef = useRef<Map<string, HTMLElement>>(new Map())
  const [isSavedOrdersOpen, setIsSavedOrdersOpen] = useState(false)
  const [pastePlanId, setPastePlanId] = useState<string | null>(null)

  // Back from Mercado Pago's payment page: show the Premium window with the fresh status.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('premium') !== 'voltou') return
    params.delete('premium')
    const query = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : ''))
    void premium.refreshSubscription()
    premium.openPremium()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Runs a Premium action, or opens the Premium window for someone who isn't subscribed yet. */
  function requirePremium(action: () => void) {
    if (premium.isPremium) action()
    else premium.openPremium()
  }

  useEffect(() => {
    if (!focusPlanId) return
    const element = planElementsRef.current.get(focusPlanId)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' })
      element.querySelector<HTMLElement>('[data-role="material-input"]')?.focus()
    }
    setFocusPlanId(null)
  }, [focusPlanId, linear.order.plans, sheet.order.plans])

  function toggleExpand(planId: string) {
    setCollapsedPlanIds((prev) => {
      const next = new Set(prev)
      if (next.has(planId)) {
        next.delete(planId)
      } else {
        next.add(planId)
      }
      return next
    })
  }

  function handleStartNewOrder() {
    linear.resetOrder()
    sheet.resetOrder()
    setOrderName('')
    setCollapsedPlanIds(new Set())
  }

  function handleAddPlan() {
    const newPlanId = activeTab === 'linear' ? linear.addPlan() : sheet.addPlan()
    setFocusPlanId(newPlanId)
  }

  const hasCalculatedLinearPlan = linear.order.plans.some((plan) => plan.calculationStatus === 'calculated')
  const hasCalculatedSheetPlan = sheet.order.plans.some((plan) => plan.calculationStatus === 'calculated')
  const hasCalculatedPlan = activeTab === 'linear' ? hasCalculatedLinearPlan : hasCalculatedSheetPlan

  const linearOrderForReport = { ...linear.order, name: orderName }
  const sheetOrderForReport = { ...sheet.order, name: orderName }

  return (
    <div className="app-shell">
      <OrderHeader
        orderName={orderName}
        onOrderNameChange={setOrderName}
        canGenerateReport={hasCalculatedPlan}
        onGenerateReport={() => setIsReportOpen(true)}
        onStartNewOrder={handleStartNewOrder}
      />

      <div className="premium-bar">
        <button type="button" className="premium-bar__button" onClick={() => requirePremium(() => setIsSavedOrdersOpen(true))}>
          <Cloud size={16} aria-hidden="true" /> Minhas ordens na nuvem
        </button>
        <button type="button" className="premium-bar__button premium-bar__button--accent" onClick={premium.openPremium}>
          <Crown size={16} aria-hidden="true" />
          {premium.isPremium ? 'Você é Premium' : 'Conheça o Premium'}
        </button>
      </div>

      <div className="plan-type-switcher">
        <SegmentedControl value={activeTab} options={PLAN_TYPE_OPTIONS} onChange={setActiveTab} ariaLabel="Tipo de plano" />
      </div>

      <main className="plan-list">
        {activeTab === 'linear' &&
          linear.order.plans.map((plan, index) => (
            <CuttingPlanCard
              key={plan.id}
              ref={(element) => {
                if (element) planElementsRef.current.set(plan.id, element)
                else planElementsRef.current.delete(plan.id)
              }}
              plan={plan}
              planNumber={index + 1}
              isExpanded={!collapsedPlanIds.has(plan.id)}
              onToggleExpand={() => toggleExpand(plan.id)}
              onUpdateMaterial={(value) => linear.setMaterialName(plan.id, value)}
              onUpdateStockLength={(value) => linear.setStockLength(plan.id, value)}
              onUpdateKerf={(value) => linear.setKerf(plan.id, value)}
              onAddItem={() => linear.addItem(plan.id)}
              onUpdateItem={(itemId, partial) => linear.updateItem(plan.id, itemId, partial)}
              onRemoveItem={(itemId) => linear.removeItem(plan.id, itemId)}
              onCalculate={() => linear.calculatePlan(plan.id)}
              onRemovePlan={() => linear.removePlan(plan.id)}
              onPasteMeasures={() => requirePremium(() => setPastePlanId(plan.id))}
              materialSlot={
                <MaterialPicker
                  kind="linear"
                  current={{
                    name: plan.materialName,
                    stock_length_mm: plan.stockLengthMm,
                    sheet_width_mm: null,
                    sheet_length_mm: null,
                    kerf_mm: plan.kerfMm,
                  }}
                  onApply={(material) => {
                    linear.setMaterialName(plan.id, material.name)
                    if (material.stock_length_mm !== null) linear.setStockLength(plan.id, material.stock_length_mm)
                    if (material.kerf_mm !== null) linear.setKerf(plan.id, material.kerf_mm)
                  }}
                />
              }
            />
          ))}

        {activeTab === 'sheet' &&
          sheet.order.plans.map((plan, index) => (
            <SheetCuttingPlanCard
              key={plan.id}
              ref={(element) => {
                if (element) planElementsRef.current.set(plan.id, element)
                else planElementsRef.current.delete(plan.id)
              }}
              plan={plan}
              planNumber={index + 1}
              isExpanded={!collapsedPlanIds.has(plan.id)}
              onToggleExpand={() => toggleExpand(plan.id)}
              onUpdateMaterial={(value) => sheet.setMaterialName(plan.id, value)}
              onUpdateSheetWidth={(value) => sheet.setSheetWidth(plan.id, value)}
              onUpdateSheetLength={(value) => sheet.setSheetLength(plan.id, value)}
              onUpdateKerf={(value) => sheet.setKerf(plan.id, value)}
              onUpdateAllowRotation={(value) => sheet.setAllowRotation(plan.id, value)}
              onAddItem={() => sheet.addItem(plan.id)}
              onUpdateItem={(itemId, partial) => sheet.updateItem(plan.id, itemId, partial)}
              onRemoveItem={(itemId) => sheet.removeItem(plan.id, itemId)}
              onCalculate={() => sheet.calculatePlan(plan.id)}
              onRemovePlan={() => sheet.removePlan(plan.id)}
              onPasteMeasures={() => requirePremium(() => setPastePlanId(plan.id))}
              materialSlot={
                <MaterialPicker
                  kind="sheet"
                  current={{
                    name: plan.materialName,
                    stock_length_mm: null,
                    sheet_width_mm: plan.sheetWidthMm,
                    sheet_length_mm: plan.sheetLengthMm,
                    kerf_mm: plan.kerfMm,
                  }}
                  onApply={(material) => {
                    sheet.setMaterialName(plan.id, material.name)
                    if (material.sheet_width_mm !== null) sheet.setSheetWidth(plan.id, material.sheet_width_mm)
                    if (material.sheet_length_mm !== null) sheet.setSheetLength(plan.id, material.sheet_length_mm)
                    if (material.kerf_mm !== null) sheet.setKerf(plan.id, material.kerf_mm)
                  }}
                />
              }
            />
          ))}

        <button type="button" className="add-plan-card" onClick={handleAddPlan}>
          <Plus size={20} />
          <span>
            <strong>
              {activeTab === 'linear' ? 'Adicionar outro plano de corte' : 'Adicionar outro plano de chapa'}
            </strong>
            <small>Crie um plano separado para outro tipo de material.</small>
          </span>
        </button>

        <div className="app-actions">
          <Button
            variant="secondary"
            disabled={!hasCalculatedPlan}
            onClick={() => setIsReportOpen(true)}
            title={!hasCalculatedPlan ? 'Calcule ao menos um plano para gerar o relatório.' : undefined}
          >
            {activeTab === 'linear' ? 'Gerar relatório de corte' : 'Gerar relatório de chapas'}
          </Button>
        </div>
      </main>

      {activeTab === 'linear' ? (
        <SavedOrdersModal
          open={isSavedOrdersOpen}
          onClose={() => setIsSavedOrdersOpen(false)}
          kind="linear"
          currentName={orderName}
          currentOrder={linear.order}
          isValidOrder={isCuttingOrder}
          onOpenOrder={(name, order) => {
            linear.replaceOrder(order)
            setOrderName(name)
          }}
        />
      ) : (
        <SavedOrdersModal
          open={isSavedOrdersOpen}
          onClose={() => setIsSavedOrdersOpen(false)}
          kind="sheet"
          currentName={orderName}
          currentOrder={sheet.order}
          isValidOrder={isSheetCuttingOrder}
          onOpenOrder={(name, order) => {
            sheet.replaceOrder(order)
            setOrderName(name)
          }}
        />
      )}

      {activeTab === 'linear' ? (
        <PasteMeasuresModal
          kind="linear"
          open={pastePlanId !== null}
          onClose={() => setPastePlanId(null)}
          onApply={(measures) => pastePlanId && linear.appendItems(pastePlanId, measures)}
        />
      ) : (
        <PasteMeasuresModal
          kind="sheet"
          open={pastePlanId !== null}
          onClose={() => setPastePlanId(null)}
          onApply={(measures) => pastePlanId && sheet.appendItems(pastePlanId, measures)}
        />
      )}

      {activeTab === 'linear' ? (
        <CuttingReportModal open={isReportOpen} order={linearOrderForReport} onClose={() => setIsReportOpen(false)} />
      ) : (
        <SheetCuttingReportModal open={isReportOpen} order={sheetOrderForReport} onClose={() => setIsReportOpen(false)} />
      )}
    </div>
  )
}

export default App
