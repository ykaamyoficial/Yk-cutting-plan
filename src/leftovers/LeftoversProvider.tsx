import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { IS_PREVIEW } from '../premium/config'
import { usePremium } from '../premium/premiumState'
import { supabase } from '../premium/supabaseClient'
import { usePersistentState } from '../shared/hooks/usePersistentState'
import { createId } from '../shared/utils/id'
import {
  addLeftovers,
  diffLeftovers,
  isStoredLeftoverList,
  LeftoversContext,
  takeLeftovers,
  type LeftoversAccess,
  type LeftoversState,
  type StoredLeftover,
} from './leftovers'

interface CloudRow {
  id: string
  kind: 'linear' | 'sheet'
  material: string
  length_mm: number
  width_mm: number | null
  quantity: number
  saved_at: string
}

const toRow = (item: StoredLeftover): CloudRow => ({
  id: item.id,
  kind: item.kind,
  material: item.material,
  length_mm: item.lengthMm,
  width_mm: item.widthMm,
  quantity: item.quantity,
  saved_at: item.savedAt,
})

const fromRow = (row: CloudRow): StoredLeftover => ({
  id: row.id,
  kind: row.kind,
  material: row.material,
  lengthMm: row.length_mm,
  widthMm: row.width_mm,
  quantity: row.quantity,
  savedAt: row.saved_at,
})

/**
 * The saved leftovers list is Premium: it lives in the account ("leftovers" table).
 * The preview keeps it in this browser so it can be tried. Anything a browser saved
 * before is never erased: it waits there until the person has Premium.
 */
export function LeftoversProvider({ children }: { children: ReactNode }) {
  const premium = usePremium()
  const access: LeftoversAccess = premium.isPremium && supabase !== null ? 'cloud' : IS_PREVIEW ? 'preview' : 'locked'
  const [device, setDevice] = usePersistentState<StoredLeftover[]>('leftovers', () => [], isStoredLeftoverList)
  const [cloud, setCloud] = useState<StoredLeftover[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadCloud = useCallback(async () => {
    if (!supabase || access !== 'cloud') return
    setLoading(true)
    const { data, error: loadError } = await supabase.from('leftovers').select('*').order('saved_at')
    setLoading(false)
    if (loadError) setError('Não consegui carregar as sobras da nuvem. Confira a internet e tente de novo.')
    else {
      setError(null)
      setCloud(((data ?? []) as CloudRow[]).map(fromRow))
    }
  }, [access])

  useEffect(() => {
    void loadCloud()
  }, [loadCloud])

  const value = useMemo<LeftoversState>(() => {
    if (access !== 'cloud' || !supabase) {
      const usable = access === 'preview'
      const locked = async () => ({ error: 'A lista de sobras é do Premium.' })
      return {
        access,
        leftovers: usable ? device : [],
        loading: false,
        error: null,
        deviceWaiting: usable ? [] : device,
        add: usable
          ? async (pieces) => {
              setDevice((prev) => addLeftovers(prev, pieces, createId, new Date()))
              return { error: null }
            }
          : locked,
        take: usable
          ? async (used) => {
              setDevice((prev) => takeLeftovers(prev, used))
              return { error: null }
            }
          : locked,
        remove: usable
          ? async (id) => {
              setDevice((prev) => prev.filter((item) => item.id !== id))
              return { error: null }
            }
          : locked,
        moveDeviceToCloud: locked,
      }
    }
    const client = supabase
    const write = async (next: StoredLeftover[]) => {
      const { insert, update, remove } = diffLeftovers(cloud, next)
      const results = await Promise.all([
        insert.length > 0 ? client.from('leftovers').insert(insert.map(toRow)) : Promise.resolve({ error: null }),
        ...update.map((item) => client.from('leftovers').update({ quantity: item.quantity }).eq('id', item.id)),
        remove.length > 0 ? client.from('leftovers').delete().in('id', remove) : Promise.resolve({ error: null }),
      ])
      await loadCloud()
      return results.some((result) => result.error) ? { error: 'Não consegui atualizar todas as sobras. Confira a lista e tente de novo.' } : { error: null }
    }
    return {
      access,
      leftovers: cloud,
      loading,
      error,
      deviceWaiting: device,
      add: (pieces) => write(addLeftovers(cloud, pieces, createId, new Date())),
      take: (used) => write(takeLeftovers(cloud, used)),
      remove: (id) => write(cloud.filter((item) => item.id !== id)),
      async moveDeviceToCloud() {
        const result = await write(addLeftovers(cloud, device, createId, new Date()))
        if (!result.error) setDevice([])
        return result
      },
    }
  }, [access, device, setDevice, cloud, loading, error, loadCloud])

  return <LeftoversContext.Provider value={value}>{children}</LeftoversContext.Provider>
}
