import { Columns3, Crown, LayoutGrid, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { IconButton } from '../components/ui/IconButton'
import { NumberField } from '../components/ui/NumberField'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { IS_PREVIEW } from '../premium/config'
import type { SavedMaterial } from '../premium/MaterialPicker'
import { usePremium } from '../premium/premiumState'
import { supabase } from '../premium/supabaseClient'
import { PageHeader } from './PageHeader'

type Kind = 'linear' | 'sheet'

const KIND_OPTIONS: Array<{ value: Kind; label: string }> = [
  { value: 'linear', label: 'Barra' },
  { value: 'sheet', label: 'Chapa' },
]

function describe(material: SavedMaterial): string {
  const size =
    material.kind === 'linear'
      ? material.stock_length_mm !== null
        ? `Barra de ${material.stock_length_mm} mm`
        : 'Barra'
      : material.sheet_width_mm !== null && material.sheet_length_mm !== null
        ? `Chapa de ${material.sheet_width_mm} × ${material.sheet_length_mm} mm`
        : 'Chapa'
  return material.kerf_mm !== null ? `${size} · corte de ${material.kerf_mm} mm` : size
}

export function MaterialsPage() {
  const premium = usePremium()

  return (
    <div className="page">
      <PageHeader title="Materiais" subtitle="Os materiais que você usa sempre, prontos para escolher em cada plano." />
      {premium.isPremium ? <MaterialLibrary /> : <LockedLibrary isPreview={IS_PREVIEW} onOpenPremium={premium.openPremium} />}
    </div>
  )
}

function LockedLibrary({ isPreview, onOpenPremium }: { isPreview: boolean; onOpenPremium: () => void }) {
  return (
    <section className="card panel panel--locked">
      <span className="badge-premium">
        <Crown size={12} aria-hidden="true" /> Premium
      </span>
      <h2 className="panel__title">Biblioteca de materiais</h2>
      <ul className="feature-list">
        <li>Cadastre o metalon 20×20 de 6000 mm ou a chapa de MDF de 1830 × 2750 mm uma vez só.</li>
        <li>Em cada plano, escolha o material numa lista e as medidas entram sozinhas.</li>
        <li>A lista fica na sua conta e aparece em qualquer aparelho.</li>
      </ul>
      {isPreview && <p className="panel__hint">Nesta prévia a biblioteca não está ligada, porque ela precisa de uma conta.</p>}
      <div className="panel__actions">
        <Button variant="primary" icon={<Crown size={16} />} onClick={onOpenPremium}>
          Conhecer o Premium
        </Button>
      </div>
    </section>
  )
}

function MaterialLibrary() {
  const [materials, setMaterials] = useState<SavedMaterial[]>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState<string | null>(null)
  const [kind, setKind] = useState<Kind>('linear')
  const [name, setName] = useState('')
  const [stockLength, setStockLength] = useState<number | null>(null)
  const [sheetWidth, setSheetWidth] = useState<number | null>(null)
  const [sheetLength, setSheetLength] = useState<number | null>(null)
  const [kerf, setKerf] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    const { data, error } = await supabase.from('materials').select('*').order('name')
    setLoading(false)
    if (error) setMessage('Não consegui carregar os materiais. Confira a internet e tente de novo.')
    else setMaterials((data ?? []) as SavedMaterial[])
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleAdd(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    if (!name.trim()) {
      setMessage('Dê um nome ao material.')
      return
    }
    setSaving(true)
    const { error } = await supabase.from('materials').insert({
      kind,
      name: name.trim(),
      stock_length_mm: kind === 'linear' ? stockLength : null,
      sheet_width_mm: kind === 'sheet' ? sheetWidth : null,
      sheet_length_mm: kind === 'sheet' ? sheetLength : null,
      kerf_mm: kerf,
    })
    setSaving(false)
    if (error) {
      setMessage('Não consegui salvar o material. Tente de novo.')
      return
    }
    setMessage(`"${name.trim()}" foi salvo.`)
    setName('')
    void load()
  }

  async function handleDelete(material: SavedMaterial) {
    if (!supabase) return
    const { error } = await supabase.from('materials').delete().eq('id', material.id)
    if (error) setMessage('Não consegui apagar. Tente de novo.')
    else setMaterials((prev) => prev.filter((item) => item.id !== material.id))
  }

  return (
    <div className="page-grid">
      <section className="card panel">
        <h2 className="panel__title">Seus materiais</h2>
        {loading ? (
          <p className="panel__empty">Carregando...</p>
        ) : materials.length === 0 ? (
          <p className="panel__empty">Nenhum material ainda. Cadastre o primeiro ao lado.</p>
        ) : (
          <ul className="row-list">
            {materials.map((material) => (
              <li key={material.id} className="row-list__item">
                <span className="row-list__button row-list__button--static">
                  {material.kind === 'linear' ? <Columns3 size={16} aria-hidden="true" /> : <LayoutGrid size={16} aria-hidden="true" />}
                  <span>
                    <strong>{material.name}</strong>
                    <small>{describe(material)}</small>
                  </span>
                </span>
                <IconButton
                  icon={<Trash2 size={16} />}
                  label={`Apagar ${material.name}`}
                  variant="danger"
                  onClick={() => void handleDelete(material)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card panel">
        <h2 className="panel__title">Novo material</h2>
        <form className="form-stack" onSubmit={(event) => void handleAdd(event)}>
          <SegmentedControl value={kind} options={KIND_OPTIONS} onChange={setKind} ariaLabel="Tipo de material" />
          <label className="field" htmlFor="material-name">
            <span className="field__label">Nome</span>
            <div className="form-control-wrapper">
              <input
                id="material-name"
                className="form-control"
                placeholder={kind === 'linear' ? 'Ex.: Metalon 20×20' : 'Ex.: MDF 15 mm branco'}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
          </label>
          {kind === 'linear' ? (
            <NumberField label="Comprimento da barra" unit="mm" value={stockLength} onChange={setStockLength} min={1} />
          ) : (
            <div className="dimension-pair">
              <NumberField label="Largura da chapa" unit="mm" value={sheetWidth} onChange={setSheetWidth} min={1} />
              <NumberField label="Comprimento da chapa" unit="mm" value={sheetLength} onChange={setSheetLength} min={1} />
            </div>
          )}
          <NumberField label="Espessura do corte" unit="mm" value={kerf} onChange={setKerf} min={0} />
          <Button type="submit" variant="primary" icon={<Plus size={16} />} loading={saving} loadingLabel="Salvando...">
            Salvar material
          </Button>
          {message && (
            <p className="panel__hint" role="status">
              {message}
            </p>
          )}
        </form>
      </section>
    </div>
  )
}
