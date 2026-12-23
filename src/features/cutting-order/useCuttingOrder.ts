import { runLinearCut } from '../../workers/runCutting'
import { validatePlan } from '../../domain/cutting/validation'
import type { CuttingBarResult, CuttingItem, CuttingOrder, CuttingPlan, CuttingPlanResult, PlanStock, StockOption } from '../../domain/cutting/types'
import { createId } from '../../shared/utils/id'
import { isOrderLike, usePersistentState } from '../../shared/hooks/usePersistentState'
import { readSettings } from '../../settings/settings'

function createEmptyItem(): CuttingItem {
  return { id: createId(), lengthMm: null, quantity: null }
}

/**
 * The engine joins equal lengths, so names are given back afterwards: each
 * length's pieces take the names of its rows, in the order the rows were typed.
 */
export function nameBarPieces(bars: CuttingBarResult[], items: ReadonlyArray<{ lengthMm: number | null; quantity: number | null; name?: string }>): CuttingBarResult[] {
  if (!items.some((item) => item.name?.trim())) return bars
  const queues = new Map<number, string[]>()
  for (const item of items) {
    if (item.lengthMm === null || item.quantity === null) continue
    const queue = queues.get(item.lengthMm) ?? []
    for (let k = 0; k < item.quantity; k++) queue.push(item.name?.trim() ?? '')
    queues.set(item.lengthMm, queue)
  }
  return bars.map((bar) => ({
    ...bar,
    pieces: bar.pieces.map((piece) => {
      const name = queues.get(piece.lengthMm)?.shift()
      return name ? { ...piece, name } : piece
    }),
  }))
}

/** The typed sizes that are complete (a length, and a count for leftovers). */
function validStocks(stocks: PlanStock[] | undefined): StockOption[] {
  return (stocks ?? [])
    .filter((stock) => stock.lengthMm !== null && stock.lengthMm > 0 && (stock.kind === 'new' || (stock.quantity ?? 0) > 0))
    .map((stock) => ({ id: stock.id, lengthMm: stock.lengthMm as number, quantity: stock.kind === 'new' ? null : stock.quantity, kind: stock.kind }))
}

function createEmptyPlan(): CuttingPlan {
  const settings = readSettings()
  return {
    id: createId(),
    materialName: '',
    stockLengthMm: settings.defaultStockLengthMm,
    kerfMm: settings.defaultKerfMm,
    items: [createEmptyItem()],
    result: null,
    calculationStatus: 'not_calculated',
  }
}

function createEmptyOrder(): CuttingOrder {
  return {
    id: createId(),
    name: '',
    plans: [createEmptyPlan()],
  }
}

function invalidateIfCalculated(plan: CuttingPlan): CuttingPlan {
  if (plan.calculationStatus === 'calculated') {
    return { ...plan, calculationStatus: 'changed' }
  }
  return plan
}

export function useCuttingOrder() {
  const [order, setOrder] = usePersistentState<CuttingOrder>('linear-order', createEmptyOrder, (value): value is CuttingOrder => isOrderLike(value))

  function updatePlan(planId: string, mutate: (plan: CuttingPlan) => CuttingPlan) {
    setOrder((prev) => ({
      ...prev,
      plans: prev.plans.map((plan) => (plan.id === planId ? mutate(plan) : plan)),
    }))
  }

  function setOrderName(name: string) {
    setOrder((prev) => ({ ...prev, name }))
  }

  function setMaterialName(planId: string, materialName: string) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, materialName }))
  }

  function setStockLength(planId: string, stockLengthMm: number | null) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, stockLengthMm }))
  }

  function setKerf(planId: string, kerfMm: number | null) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, kerfMm }))
  }

  /** Other bar lengths and leftovers for the plan. */
  /** Prices only change the cost, never the cut: the plan stays calculated. */
  function setPrices(planId: string, prices: NonNullable<CuttingPlan['prices']>) {
    updatePlan(planId, (plan) => ({ ...plan, prices }))
  }

  function setExtraStocks(planId: string, extraStocks: PlanStock[]) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, extraStocks }))
  }

  function addItem(planId: string): string {
    const newItem = createEmptyItem()
    updatePlan(planId, (plan) =>
      invalidateIfCalculated({ ...plan, items: [...plan.items, newItem] }),
    )
    return newItem.id
  }

  function updateItem(planId: string, itemId: string, partial: Partial<Omit<CuttingItem, 'id'>>) {
    updatePlan(planId, (plan) =>
      invalidateIfCalculated({
        ...plan,
        items: plan.items.map((item) => (item.id === itemId ? { ...item, ...partial } : item)),
      }),
    )
  }

  function removeItem(planId: string, itemId: string) {
    updatePlan(planId, (plan) =>
      invalidateIfCalculated({ ...plan, items: plan.items.filter((item) => item.id !== itemId) }),
    )
  }

  /** Adds a list of measures (e.g. pasted from Excel), dropping the empty rows first. */
  function appendItems(planId: string, measures: Array<{ lengthMm: number; quantity: number }>) {
    updatePlan(planId, (plan) =>
      invalidateIfCalculated({
        ...plan,
        items: [
          ...plan.items.filter((item) => item.lengthMm !== null || item.quantity !== null),
          ...measures.map((measure) => ({ id: createId(), ...measure })),
        ],
      }),
    )
  }

  /** Swaps the whole order, e.g. when opening one saved in the cloud. */
  function replaceOrder(next: CuttingOrder) {
    setOrder(next)
  }

  /** Clears every plan and starts again with one empty plan. */
  function resetOrder() {
    setOrder(createEmptyOrder())
  }

  function addPlan(): string {
    const newPlan = createEmptyPlan()
    setOrder((prev) => ({ ...prev, plans: [...prev.plans, newPlan] }))
    return newPlan.id
  }

  function removePlan(planId: string) {
    setOrder((prev) => ({ ...prev, plans: prev.plans.filter((plan) => plan.id !== planId) }))
  }

  async function calculatePlan(planId: string): Promise<void> {
    const plan = order.plans.find((p) => p.id === planId)
    if (!plan) return

    const validation = validatePlan(plan)
    if (!validation.isValid) return

    const validItems = plan.items.filter((item) => {
      const errors = validation.itemErrors.get(item.id)
      return errors && !errors.lengthError && !errors.quantityError
    })

    const totalRequestedPieces = validItems.reduce((sum, item) => sum + (item.quantity ?? 0), 0)

    try {
      const output = await runLinearCut({
        stockLengthMm: plan.stockLengthMm as number,
        kerfMm: plan.kerfMm as number,
        extraStocks: validStocks(plan.extraStocks),
        items: validItems.map((item) => ({
          lengthMm: item.lengthMm as number,
          quantity: item.quantity as number,
        })),
      })

      const bars = nameBarPieces(output.bars, validItems)
      const result: CuttingPlanResult = {
        stockLengthMm: plan.stockLengthMm as number,
        kerfMm: plan.kerfMm as number,
        requiredStockCount: output.requiredStockCount,
        usedLeftoverCount: output.usedLeftoverCount,
        totalRequestedPieces,
        bars,
        optimizationStatus: output.optimizationStatus,
        calculationTimeMs: output.calculationTimeMs,
      }

      // The search runs in the background: if the plan was edited meanwhile, the result is out of date.
      const snapshot = JSON.stringify([plan.stockLengthMm, plan.kerfMm, plan.items, plan.extraStocks ?? []])
      updatePlan(planId, (current) =>
        JSON.stringify([current.stockLengthMm, current.kerfMm, current.items, current.extraStocks ?? []]) === snapshot
          ? { ...current, result, calculationStatus: 'calculated' }
          : { ...current, result, calculationStatus: 'changed' },
      )
    } catch (error) {
      console.error('Falha ao calcular o plano de corte:', error)
      updatePlan(planId, (current) => ({ ...current, result: null, calculationStatus: 'error' }))
    }
  }

  /** Records that the plan was cut and the leftover list was updated (so it isn't done twice). */
  function markLeftoversApplied(planId: string) {
    updatePlan(planId, (plan) => (plan.result ? { ...plan, result: { ...plan.result, leftoversApplied: true } } : plan))
  }

  return {
    order,
    markLeftoversApplied,
    setOrderName,
    setMaterialName,
    setStockLength,
    setKerf,
    setExtraStocks,
    setPrices,
    addItem,
    updateItem,
    removeItem,
    addPlan,
    removePlan,
    calculatePlan,
    resetOrder,
    appendItems,
    replaceOrder,
  }
}
