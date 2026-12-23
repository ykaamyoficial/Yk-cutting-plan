import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { usePremium } from '../premium/premiumState'
import { supabase } from '../premium/supabaseClient'
import { usePersistentState } from '../shared/hooks/usePersistentState'
import { createId } from '../shared/utils/id'
import { isSavedMaterialList, MaterialsContext, upsertMaterial, type MaterialsState, type SavedMaterial } from './materials'

/**
 * Free: the list lives in this browser. Premium: it lives in the cloud, and
 * anything still on the device can be moved there.
 */
export function MaterialsProvider({ children }: { children: ReactNode }) {
  const premium = usePremium()
  const useCloud = premium.isPremium && supabase !== null
  const [deviceMaterials, setDeviceMaterials] = usePersistentState<SavedMaterial[]>('materials', () => [], isSavedMaterialList)
  const [cloudMaterials, setCloudMaterials] = useState<SavedMaterial[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadCloud = useCallback(async () => {
    if (!supabase || !useCloud) return
    setLoading(true)
    const { data, error: loadError } = await supabase.from('materials').select('*').order('name')
    setLoading(false)
    if (loadError) setError('Não consegui carregar os materiais da nuvem. Confira a internet e tente de novo.')
    else {
      setError(null)
      setCloudMaterials((data ?? []) as SavedMaterial[])
    }
  }, [useCloud])

  useEffect(() => {
    void loadCloud()
  }, [loadCloud])

  const value = useMemo<MaterialsState>(() => {
    if (!useCloud || !supabase) {
      return {
        where: 'device',
        materials: deviceMaterials,
        loading: false,
        error: null,
        deviceOnlyCount: 0,
        async addMaterial(material) {
          setDeviceMaterials((prev) => upsertMaterial(prev, { ...material, id: createId() }))
          return { error: null }
        },
        async removeMaterial(id) {
          setDeviceMaterials((prev) => prev.filter((item) => item.id !== id))
          return { error: null }
        },
        async moveDeviceMaterialsToCloud() {
          return { error: 'A nuvem é do Premium.' }
        },
      }
    }
    const client = supabase
    return {
      where: 'cloud',
      materials: cloudMaterials,
      loading,
      error,
      deviceOnlyCount: deviceMaterials.length,
      async addMaterial(material) {
        const existing = cloudMaterials.find(
          (item) => item.kind === material.kind && item.name.toLocaleLowerCase('pt-BR') === material.name.toLocaleLowerCase('pt-BR'),
        )
        const { error: saveError } = existing
          ? await client.from('materials').update(material).eq('id', existing.id)
          : await client.from('materials').insert(material)
        if (saveError) return { error: 'Não consegui salvar o material. Tente de novo.' }
        await loadCloud()
        return { error: null }
      },
      async removeMaterial(id) {
        const { error: deleteError } = await client.from('materials').delete().eq('id', id)
        if (deleteError) return { error: 'Não consegui apagar. Tente de novo.' }
        setCloudMaterials((prev) => prev.filter((item) => item.id !== id))
        return { error: null }
      },
      async moveDeviceMaterialsToCloud() {
        const toSend = deviceMaterials.filter(
          (local) =>
            !cloudMaterials.some(
              (cloud) => cloud.kind === local.kind && cloud.name.toLocaleLowerCase('pt-BR') === local.name.toLocaleLowerCase('pt-BR'),
            ),
        )
        if (toSend.length > 0) {
          const { error: sendError } = await client.from('materials').insert(toSend.map(({ id: _id, ...rest }) => rest))
          if (sendError) return { error: 'Não consegui enviar os materiais. Tente de novo.' }
        }
        setDeviceMaterials([])
        await loadCloud()
        return { error: null }
      },
    }
  }, [useCloud, deviceMaterials, setDeviceMaterials, cloudMaterials, loading, error, loadCloud])

  return <MaterialsContext.Provider value={value}>{children}</MaterialsContext.Provider>
}
