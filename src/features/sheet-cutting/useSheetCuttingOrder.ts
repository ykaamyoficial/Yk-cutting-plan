import { runSheetCut } from '../../workers/runCutting'
import { validateSheetPlan } from '../../domain/sheet-cutting/validation'
import type { SheetCutItem, SheetCuttingItem, SheetCuttingOrder, SheetCuttingPlan, SheetPlanStock, SheetStockOption } from '../../domain/sheet-cutting/types'
import { createId } from '../../shared/utils/id'
import { isOrderLike, usePersistentState } from '../../shared/hooks/usePersistentState'
import { readSettings } from '../../settings/settings'

/** The typed sizes that are complete (both sides, and a count for leftovers). */
function validSheetStocks(stocks: SheetPlanStock[] | undefined): SheetStockOption[] {
  return (stocks ?? [])
    .filter((s) => (s.widthMm ?? 0) > 0 && (s.lengthMm ?? 0) > 0 && (s.kind === 'new' || (s.quantity ?? 0) > 0))
    .map((s) => ({ id: s.id, widthMm: s.widthMm as number, heightMm: s.lengthMm as number, quantity: s.kind === 'new' ? null : s.quantity, kind: s.kind }))
}

/** Merges rows that share the same width×height into one measure with a summed quantity, same as the linear module's item normalization. */
function normalizeItems(
  items: readonly { widthMm: number; heightMm: number; quantity: number; allowRotation: boolean; name?: string }[],
): SheetCutItem[] {
  const grouped = new Map<string, SheetCutItem>()
  for (const item of items) {
    // Rows with different names stay apart, so each piece keeps its name on the drawing.
    const name = item.name?.trim() ?? ''
    const id = `${item.widthMm}x${item.heightMm}${name ? `|${name}` : ''}`
    const existing = grouped.get(id)
    grouped.set(id, {
      id,
      ...(name ? { name } : {}),
      widthMm: item.widthMm,
      heightMm: item.heightMm,
      quantity: (existing?.quantity ?? 0) + item.quantity,
      allowRotation: item.allowRotation,
    })
  }
  return Array.from(grouped.values())
}

function createEmptyItem(): SheetCuttingItem {
  return { id: createId(), widthMm: null, lengthMm: null, quantity: null }
}

function createEmptyPlan(): SheetCuttingPlan {
  const settings = readSettings()
  return {
    id: createId(),
    materialName: '',
    sheetWidthMm: settings.defaultSheetWidthMm,
    sheetLengthMm: settings.defaultSheetLengthMm,
    kerfMm: settings.defaultKerfMm,
    edgeMarginMm: settings.defaultSheetEdgeMarginMm,
    allowRotation: settings.defaultAllowRotation,
    items: [createEmptyItem()],
    result: null,
    calculationStatus: 'not_calculated',
  }
}

function createEmptyOrder(): SheetCuttingOrder {
  return {
    id: createId(),
    name: '',
    plans: [createEmptyPlan()],
  }
}

function invalidateIfCalculated(plan: SheetCuttingPlan): SheetCuttingPlan {
  if (plan.calculationStatus === 'calculated') {
    return { ...plan, calculationStatus: 'changed' }
  }
  return plan
}

export function useSheetCuttingOrder() {
  const [order, setOrder] = usePersistentState<SheetCuttingOrder>('sheet-order', createEmptyOrder, (value): value is SheetCuttingOrder => isOrderLike(value))

  function updatePlan(planId: string, mutate: (plan: SheetCuttingPlan) => SheetCuttingPlan) {
    setOrder((prev) => ({
      ...prev,
      plans: prev.plans.map((plan) => (plan.id === planId ? mutate(plan) : plan)),
    }))
  }

  function setMaterialName(planId: string, materialName: string) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, materialName }))
  }

  function setSheetWidth(planId: string, sheetWidthMm: number | null) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, sheetWidthMm }))
  }

  function setSheetLength(planId: string, sheetLengthMm: number | null) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, sheetLengthMm }))
  }

  function setKerf(planId: string, kerfMm: number | null) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, kerfMm }))
  }

  /** Other sheet sizes and leftovers for the plan. */
  function setExtraStocks(planId: string, extraStocks: SheetPlanStock[]) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, extraStocks }))
  }

  function setEdgeMargin(planId: string, edgeMarginMm: number | null) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, edgeMarginMm }))
  }

  function setAllowRotation(planId: string, allowRotation: boolean) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, allowRotation }))
  }

  function addItem(planId: string): string {
    const newItem = createEmptyItem()
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, items: [...plan.items, newItem] }))
    return newItem.id
  }

  function updateItem(planId: string, itemId: string, partial: Partial<Omit<SheetCuttingItem, 'id'>>) {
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

  /** Adds a list of pieces (e.g. pasted from Excel), dropping the empty rows first. */
  function appendItems(planId: string, measures: Array<{ widthMm: number; lengthMm: number; quantity: number }>) {
    updatePlan(planId, (plan) =>
      invalidateIfCalculated({
        ...plan,
        items: [
          ...plan.items.filter((item) => item.widthMm !== null || item.lengthMm !== null || item.quantity !== null),
          ...measures.map((measure) => ({ id: createId(), ...measure })),
        ],
      }),
    )
  }

  /** Swaps the whole order, e.g. when opening one saved in the cloud. */
  function replaceOrder(next: SheetCuttingOrder) {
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

    const validation = validateSheetPlan(plan)
    if (!validation.isValid) return

    const validItems = plan.items.filter((item) => {
      const errors = validation.itemErrors.get(item.id)
      return errors && !errors.widthError && !errors.lengthError && !errors.quantityError && !errors.fitError
    })

    try {
      const output = await runSheetCut({
        sheetWidthMm: plan.sheetWidthMm as number,
        sheetHeightMm: plan.sheetLengthMm as number,
        kerfMm: plan.kerfMm as number,
        edgeMarginMm: plan.edgeMarginMm ?? 0,
        extraStocks: validSheetStocks(plan.extraStocks),
        items: normalizeItems(
          validItems.map((item) => ({
            widthMm: item.widthMm as number,
            heightMm: item.lengthMm as number,
            quantity: item.quantity as number,
            allowRotation: plan.allowRotation,
            name: item.name,
          })),
        ),
      })

      // The search runs in the background: if the plan was edited meanwhile, the result is out of date.
      const snapshot = JSON.stringify([plan.sheetWidthMm, plan.sheetLengthMm, plan.kerfMm, plan.edgeMarginMm ?? 0, plan.allowRotation, plan.items, plan.extraStocks ?? []])
      updatePlan(planId, (current) =>
        JSON.stringify([current.sheetWidthMm, current.sheetLengthMm, current.kerfMm, current.edgeMarginMm ?? 0, current.allowRotation, current.items, current.extraStocks ?? []]) ===
        snapshot
          ? { ...current, result: output, calculationStatus: 'calculated' }
          : { ...current, result: output, calculationStatus: 'changed' },
      )
    } catch (error) {
      console.error('Falha ao calcular o plano de corte de chapas:', error)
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
    setMaterialName,
    setSheetWidth,
    setSheetLength,
    setKerf,
    setEdgeMargin,
    setExtraStocks,
    setAllowRotation,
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
