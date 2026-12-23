import { runSheetCut } from '../../workers/runCutting'
import { cutSize, edgesCode, hasEdges, type PieceEdges } from '../../domain/sheet-cutting/edgeBanding'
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

/**
 * Merges rows that share the same measure into one with a summed quantity. Rows that
 * differ in name, tape or grain stay apart, so each keeps them on the drawing. Taped
 * pieces are cut smaller by the tape when the plan says so; grain pieces never turn.
 */
export function normalizeItems(
  items: readonly {
    widthMm: number
    heightMm: number
    quantity: number
    allowRotation: boolean
    name?: string
    edges?: PieceEdges
    grain?: boolean
  }[],
  tape: { tapeMm: number; discount: boolean } = { tapeMm: 0, discount: false },
): SheetCutItem[] {
  const grouped = new Map<string, SheetCutItem>()
  for (const item of items) {
    const name = item.name?.trim() ?? ''
    const edges = hasEdges(item.edges) ? item.edges : undefined
    const grain = item.grain === true
    const cut = cutSize(item.widthMm, item.heightMm, edges, tape.tapeMm, tape.discount)
    const extras = [name, edgesCode(edges) && `${Number(edges?.c1)}${Number(edges?.c2)}${Number(edges?.l1)}${Number(edges?.l2)}`, grain ? 'veio' : ''].filter(Boolean)
    const id = `${item.widthMm}x${item.heightMm}${extras.length ? `|${extras.join('|')}` : ''}`
    const existing = grouped.get(id)
    grouped.set(id, {
      id,
      ...(name ? { name } : {}),
      ...(edges ? { edges } : {}),
      ...(cut.widthMm !== item.widthMm || cut.lengthMm !== item.heightMm ? { finishedWidthMm: item.widthMm, finishedHeightMm: item.heightMm } : {}),
      ...(grain ? { grain: true } : {}),
      widthMm: cut.widthMm,
      heightMm: cut.lengthMm,
      quantity: (existing?.quantity ?? 0) + item.quantity,
      allowRotation: item.allowRotation && !grain,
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

  function setEdgeTape(planId: string, edgeTapeMm: number | null) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, edgeTapeMm }))
  }

  function setDiscountEdgeTape(planId: string, discountEdgeTape: boolean) {
    updatePlan(planId, (plan) => invalidateIfCalculated({ ...plan, discountEdgeTape }))
  }

  /** Other sheet sizes and leftovers for the plan. */
  /** Prices only change the cost, never the cut: the plan stays calculated. */
  function setPrices(planId: string, prices: NonNullable<SheetCuttingPlan['prices']>) {
    updatePlan(planId, (plan) => ({ ...plan, prices }))
  }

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
            edges: item.edges,
            grain: item.grain,
          })),
          { tapeMm: plan.edgeTapeMm ?? 0, discount: plan.discountEdgeTape === true },
        ),
      })

      // The search runs in the background: if the plan was edited meanwhile, the result is out of date.
      const snapshot = JSON.stringify([plan.sheetWidthMm, plan.sheetLengthMm, plan.kerfMm, plan.edgeMarginMm ?? 0, plan.allowRotation, plan.items, plan.extraStocks ?? [], plan.edgeTapeMm ?? null, plan.discountEdgeTape === true])
      updatePlan(planId, (current) =>
        JSON.stringify([current.sheetWidthMm, current.sheetLengthMm, current.kerfMm, current.edgeMarginMm ?? 0, current.allowRotation, current.items, current.extraStocks ?? [], current.edgeTapeMm ?? null, current.discountEdgeTape === true]) ===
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
    setPrices,
    setEdgeTape,
    setDiscountEdgeTape,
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
