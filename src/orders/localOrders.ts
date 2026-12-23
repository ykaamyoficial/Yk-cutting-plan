import type { CuttingOrder } from '../domain/cutting/types'
import type { SheetCuttingOrder } from '../domain/sheet-cutting/types'
import { isOrderLike } from '../shared/hooks/usePersistentState'

/** A whole order (its bar plans and its sheet plans) saved in this browser. */
export interface LocalSavedOrder {
  id: string
  name: string
  savedAt: string
  linear: CuttingOrder
  sheet: SheetCuttingOrder
}

/** How many orders the free version keeps in the browser. */
export const LOCAL_ORDER_LIMIT = 20

export function isLocalSavedOrderList(value: unknown): value is LocalSavedOrder[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as LocalSavedOrder).id === 'string' &&
        typeof (entry as LocalSavedOrder).name === 'string' &&
        typeof (entry as LocalSavedOrder).savedAt === 'string' &&
        isOrderLike((entry as LocalSavedOrder).linear) &&
        isOrderLike((entry as LocalSavedOrder).sheet),
    )
  )
}

/** Plans that have at least one piece filled in, so an empty starter plan doesn't count. */
export function countFilledPlans(order: { plans: { items: unknown[] }[] }): number {
  return order.plans.filter((plan) =>
    plan.items.some((item) => {
      const values = Object.entries(item as Record<string, unknown>)
        .filter(([key]) => key !== 'id')
        .map(([, v]) => v)
      return values.some((v) => typeof v === 'number' && v > 0)
    }),
  ).length
}

/**
 * Adds or replaces (same name) a saved order, newest first, keeping at most
 * LOCAL_ORDER_LIMIT entries.
 */
export function upsertLocalOrder(
  list: LocalSavedOrder[],
  entry: Omit<LocalSavedOrder, 'id' | 'savedAt'>,
  id: string,
  now: Date,
): LocalSavedOrder[] {
  const existing = list.find((item) => item.name === entry.name)
  const saved: LocalSavedOrder = { ...entry, id: existing?.id ?? id, savedAt: now.toISOString() }
  return [saved, ...list.filter((item) => item.name !== entry.name)].slice(0, LOCAL_ORDER_LIMIT)
}
