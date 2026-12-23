import { useMemo, type ReactNode } from 'react'
import { usePersistentState } from '../shared/hooks/usePersistentState'
import { createId } from '../shared/utils/id'
import { addLeftovers, isStoredLeftoverList, LeftoversContext, takeLeftovers, type LeftoversState, type StoredLeftover } from './leftovers'

/** The list of leftovers kept in the shop. It lives in this browser. */
export function LeftoversProvider({ children }: { children: ReactNode }) {
  const [leftovers, setLeftovers] = usePersistentState<StoredLeftover[]>('leftovers', () => [], isStoredLeftoverList)
  const value = useMemo<LeftoversState>(
    () => ({
      leftovers,
      add: (pieces) => setLeftovers((prev) => addLeftovers(prev, pieces, createId, new Date())),
      take: (used) => setLeftovers((prev) => takeLeftovers(prev, used)),
      remove: (id) => setLeftovers((prev) => prev.filter((item) => item.id !== id)),
    }),
    [leftovers, setLeftovers],
  )
  return <LeftoversContext.Provider value={value}>{children}</LeftoversContext.Provider>
}
