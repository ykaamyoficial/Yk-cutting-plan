import { Crown, FileText, Plus, Receipt, ShoppingCart } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/Button'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { CuttingPlanCard } from '../features/cutting-order/CuttingPlanCard'
import { CuttingReportModal } from '../features/cutting-order/CuttingReportModal'
import { OrderHeader } from '../features/cutting-order/OrderHeader'
import type { useCuttingOrder } from '../features/cutting-order/useCuttingOrder'
import { SheetCuttingPlanCard } from '../features/sheet-cutting/SheetCuttingPlanCard'
import { SheetCuttingReportModal } from '../features/sheet-cutting/SheetCuttingReportModal'
import { ShopListModal } from '../features/shopping/ShopListModal'
import { QuoteModal } from '../features/cost/QuoteModal'
import { IS_PREVIEW } from '../premium/config'
import { linearShopList, sheetShopList } from '../features/shopping/shopList'
import type { useSheetCuttingOrder } from '../features/sheet-cutting/useSheetCuttingOrder'
import { MaterialPicker } from '../premium/MaterialPicker'
import { PasteMeasuresModal } from '../premium/PasteMeasuresModal'
import { usePremium } from '../premium/premiumState'
import { PageHeader } from './PageHeader'

export type PlanType = 'linear' | 'sheet'

const PLAN_TYPE_OPTIONS: Array<{ value: PlanType; label: string }> = [
  { value: 'linear', label: 'Barras' },
  { value: 'sheet', label: 'Chapas' },
]

interface CutsPageProps {
  planType: PlanType
  onPlanTypeChange: (type: PlanType) => void
  orderName: string
  onOrderNameChange: (value: string) => void
  linear: ReturnType<typeof useCuttingOrder>
  sheet: ReturnType<typeof useSheetCuttingOrder>
  onStartNewOrder: () => void
  onSaveOrder: () => void
  savedMessage: string | null
}

export function CutsPage({
  planType,
  onPlanTypeChange,
  orderName,
  onOrderNameChange,
  linear,
  sheet,
  onStartNewOrder,
  onSaveOrder,
  savedMessage,
}: CutsPageProps) {
  const premium = usePremium()
  const [collapsedPlanIds, setCollapsedPlanIds] = useState<Set<string>>(() => new Set())
  const [isReportOpen, setIsReportOpen] = useState(false)
  const [isShopListOpen, setIsShopListOpen] = useState(false)
  const [isQuoteOpen, setIsQuoteOpen] = useState(false)
  const [focusPlanId, setFocusPlanId] = useState<string | null>(null)
  const planElementsRef = useRef<Map<string, HTMLElement>>(new Map())
  const [pastePlanId, setPastePlanId] = useState<string | null>(null)

  /** Runs a Premium action, or opens the Premium window for someone who isn't subscribed yet. */
  function requirePremium(action: () => void) {
    if (premium.isPremium) action()
    else premium.openPremium()
  }

  useEffect(() => {
    if (!focusPlanId) return
    const element = planElementsRef.current.get(focusPlanId)
    if (element) {
      element.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
      element.querySelector<HTMLElement>('[data-role="material-input"]')?.focus()
    }
    setFocusPlanId(null)
  }, [focusPlanId, linear.order.plans, sheet.order.plans])

  function toggleExpand(planId: string) {
    setCollapsedPlanIds((prev) => {
      const next = new Set(prev)
      if (next.has(planId)) next.delete(planId)
      else next.add(planId)
      return next
    })
  }

  function handleAddPlan() {
    const newPlanId = planType === 'linear' ? linear.addPlan() : sheet.addPlan()
    setFocusPlanId(newPlanId)
  }

  const hasCalculatedLinearPlan = linear.order.plans.some((plan) => plan.calculationStatus === 'calculated')
  const hasCalculatedSheetPlan = sheet.order.plans.some((plan) => plan.calculationStatus === 'calculated')
  const hasCalculatedPlan = planType === 'linear' ? hasCalculatedLinearPlan : hasCalculatedSheetPlan

  return (
    <>
      <PageHeader
        title="Cortes"
        inline
        actions={
          <SegmentedControl value={planType} options={PLAN_TYPE_OPTIONS} onChange={onPlanTypeChange} ariaLabel="Tipo de corte" />
        }
      />

      <OrderHeader
        orderName={orderName}
        onOrderNameChange={onOrderNameChange}
        onStartNewOrder={() => {
          onStartNewOrder()
          setCollapsedPlanIds(new Set())
        }}
        onSaveOrder={onSaveOrder}
        savedMessage={savedMessage}
      />

      <main className="plan-list">
        {planType === 'linear' &&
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
              onUpdateExtraStocks={(stocks) => linear.setExtraStocks(plan.id, stocks)}
              onUpdatePrices={(prices) => linear.setPrices(plan.id, prices)}
              onLeftoversApplied={() => linear.markLeftoversApplied(plan.id)}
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

        {planType === 'sheet' &&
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
              onUpdateEdgeMargin={(value) => sheet.setEdgeMargin(plan.id, value)}
              onUpdateAllowRotation={(value) => sheet.setAllowRotation(plan.id, value)}
              onAddItem={() => sheet.addItem(plan.id)}
              onUpdateItem={(itemId, partial) => sheet.updateItem(plan.id, itemId, partial)}
              onRemoveItem={(itemId) => sheet.removeItem(plan.id, itemId)}
              onCalculate={() => sheet.calculatePlan(plan.id)}
              onRemovePlan={() => sheet.removePlan(plan.id)}
              onPasteMeasures={() => requirePremium(() => setPastePlanId(plan.id))}
              onOpenReport={() => setIsReportOpen(true)}
              onOpenShopList={() => setIsShopListOpen(true)}
              onUpdateExtraStocks={(stocks) => sheet.setExtraStocks(plan.id, stocks)}
              onUpdatePrices={(prices) => sheet.setPrices(plan.id, prices)}
              onLeftoversApplied={() => sheet.markLeftoversApplied(plan.id)}
              onUpdateEdgeTape={(value) => sheet.setEdgeTape(plan.id, value)}
              onUpdateDiscountEdgeTape={(value) => sheet.setDiscountEdgeTape(plan.id, value)}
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
            <strong>{planType === 'linear' ? 'Adicionar outro plano de barras' : 'Adicionar outro plano de chapas'}</strong>
            <small>Crie um plano separado para outro material.</small>
          </span>
        </button>

        <div className="app-actions">
          <Button
            variant={hasCalculatedPlan ? 'primary' : 'secondary'}
            icon={<FileText size={18} />}
            disabled={!hasCalculatedPlan}
            onClick={() => setIsReportOpen(true)}
            title={!hasCalculatedPlan ? 'Calcule ao menos um plano para gerar o relatório.' : undefined}
          >
            {planType === 'linear' ? 'Gerar relatório de barras' : 'Gerar relatório de chapas'}
          </Button>
          <Button
            variant="secondary"
            icon={<ShoppingCart size={18} />}
            disabled={!hasCalculatedPlan}
            onClick={() => setIsShopListOpen(true)}
            title={!hasCalculatedPlan ? 'Calcule ao menos um plano para montar a lista.' : undefined}
          >
            Lista para a loja
          </Button>
          <Button
            variant="secondary"
            icon={premium.isPremium ? <Receipt size={18} /> : <Crown size={18} />}
            disabled={!hasCalculatedPlan}
            onClick={() => (premium.isPremium || IS_PREVIEW ? setIsQuoteOpen(true) : premium.openPremium())}
            title={!hasCalculatedPlan ? 'Calcule ao menos um plano para montar o orçamento.' : undefined}
          >
            Orçamento
          </Button>
        </div>
      </main>

      {planType === 'linear' ? (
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

      {planType === 'linear' ? (
        <CuttingReportModal open={isReportOpen} order={{ ...linear.order, name: orderName }} onClose={() => setIsReportOpen(false)} />
      ) : (
        <SheetCuttingReportModal open={isReportOpen} order={{ ...sheet.order, name: orderName }} onClose={() => setIsReportOpen(false)} />
      )}

      {isQuoteOpen && (
        <QuoteModal
          open
          kind={planType === 'linear' ? 'linear' : 'sheet'}
          order={planType === 'linear' ? { ...linear.order, name: orderName } : { ...sheet.order, name: orderName }}
          previewOnly={!premium.isPremium}
          onClose={() => setIsQuoteOpen(false)}
        />
      )}

      {isShopListOpen && (
        <ShopListModal
          open
          list={planType === 'linear' ? linearShopList({ ...linear.order, name: orderName }) : sheetShopList({ ...sheet.order, name: orderName })}
          onClose={() => setIsShopListOpen(false)}
        />
      )}
    </>
  )
}
