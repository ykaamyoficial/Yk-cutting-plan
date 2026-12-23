import { BookmarkPlus } from 'lucide-react'
import { useState } from 'react'
import { useMaterials, type SavedMaterial } from '../materials/materials'

export type { SavedMaterial } from '../materials/materials'

interface MaterialPickerProps {
  kind: 'linear' | 'sheet'
  /** The plan's current values, used by "Salvar este material". */
  current: Omit<SavedMaterial, 'id' | 'kind'>
  onApply: (material: SavedMaterial) => void
}

/** Pick one of the saved materials, or save the current one for next time (on the device, or in the cloud for Premium). */
export function MaterialPicker({ kind, current, onApply }: MaterialPickerProps) {
  const library = useMaterials()
  const [message, setMessage] = useState<string | null>(null)
  const materials = library.materials.filter((item) => item.kind === kind)

  async function handleSave() {
    const name = current.name.trim()
    if (!name) {
      setMessage('Dê um nome ao material antes de salvar.')
      return
    }
    const result = await library.addMaterial({ kind, ...current, name })
    setMessage(result.error ?? (library.where === 'cloud' ? 'Material salvo na nuvem.' : 'Material salvo em Materiais.'))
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
