import { BookmarkPlus, Crown } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { usePremium } from './premiumState'
import { supabase } from './supabaseClient'

export interface SavedMaterial {
  id: string
  kind: 'linear' | 'sheet'
  name: string
  stock_length_mm: number | null
  sheet_width_mm: number | null
  sheet_length_mm: number | null
  kerf_mm: number | null
}

interface MaterialPickerProps {
  kind: 'linear' | 'sheet'
  /** The plan's current values, used by "Salvar este material". */
  current: Omit<SavedMaterial, 'id' | 'kind'>
  onApply: (material: SavedMaterial) => void
}

/** Premium: pick one of the user's saved materials, or save the current one for next time. */
export function MaterialPicker({ kind, current, onApply }: MaterialPickerProps) {
  const premium = usePremium()
  const [materials, setMaterials] = useState<SavedMaterial[]>([])
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase || !premium.isPremium) return
    const { data } = await supabase.from('materials').select('*').eq('kind', kind).order('name')
    setMaterials((data ?? []) as SavedMaterial[])
  }, [kind, premium.isPremium])

  useEffect(() => {
    void load()
  }, [load])

  if (!premium.configured) return null

  if (!premium.isPremium) {
    return (
      <button type="button" className="premium-inline" onClick={premium.openPremium}>
        <Crown size={13} aria-hidden="true" /> Biblioteca de materiais (Premium)
      </button>
    )
  }

  async function handleSave() {
    if (!supabase) return
    if (!current.name.trim()) {
      setMessage('Dê um nome ao material antes de salvar.')
      return
    }
    const { error } = await supabase.from('materials').insert({ kind, ...current, name: current.name.trim() })
    setMessage(error ? 'Não consegui salvar o material.' : 'Material salvo.')
    if (!error) void load()
  }

  return (
    <div className="material-picker">
      {materials.length > 0 && (
        <select
          className="form-control material-picker__select"
          aria-label="Usar um material salvo"
          value=""
          onChange={(event) => {
            const material = materials.find((item) => item.id === event.target.value)
            if (material) onApply(material)
          }}
        >
          <option value="">Usar um material salvo...</option>
          {materials.map((material) => (
            <option key={material.id} value={material.id}>
              {material.name}
            </option>
          ))}
        </select>
      )}
      <button type="button" className="premium-inline" onClick={() => void handleSave()}>
        <BookmarkPlus size={13} aria-hidden="true" /> Salvar este material
      </button>
      {message && <span className="material-picker__message">{message}</span>}
    </div>
  )
}
