import { Cloud, CloudUpload, Columns3, Crown, LayoutGrid, Plus, Smartphone, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { IconButton } from '../components/ui/IconButton'
import { NumberField } from '../components/ui/NumberField'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { describeMaterial, LOCAL_MATERIAL_LIMIT, useMaterials, type MaterialKind } from '../materials/materials'
import { IS_PREVIEW } from '../premium/config'
import { LeftoversPanel } from '../leftovers/LeftoversPanel'
import { usePremium } from '../premium/premiumState'
import { PageHeader } from './PageHeader'

const KIND_OPTIONS: Array<{ value: MaterialKind; label: string }> = [
  { value: 'linear', label: 'Barra' },
  { value: 'sheet', label: 'Chapa' },
]

export function MaterialsPage() {
  const premium = usePremium()
  const library = useMaterials()
  const [message, setMessage] = useState<string | null>(null)
  const [kind, setKind] = useState<MaterialKind>('linear')
  const [name, setName] = useState('')
  const [stockLength, setStockLength] = useState<number | null>(null)
  const [sheetWidth, setSheetWidth] = useState<number | null>(null)
  const [sheetLength, setSheetLength] = useState<number | null>(null)
  const [kerf, setKerf] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [moving, setMoving] = useState(false)

  async function handleAdd(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setMessage('Dê um nome ao material.')
      return
    }
    setSaving(true)
    const result = await library.addMaterial({
      kind,
      name: trimmed,
      stock_length_mm: kind === 'linear' ? stockLength : null,
      sheet_width_mm: kind === 'sheet' ? sheetWidth : null,
      sheet_length_mm: kind === 'sheet' ? sheetLength : null,
      kerf_mm: kerf,
    })
    setSaving(false)
    if (result.error) {
      setMessage(result.error)
      return
    }
    setMessage(`"${trimmed}" foi salvo.`)
    setName('')
  }

  async function handleDelete(id: string) {
    const result = await library.removeMaterial(id)
    if (result.error) setMessage(result.error)
  }

  async function handleMove() {
    setMoving(true)
    const result = await library.moveDeviceMaterialsToCloud()
    setMoving(false)
    setMessage(result.error ?? 'Os materiais do aparelho agora estão na nuvem.')
  }

  const isCloud = library.where === 'cloud'

  return (
    <div className="page">
      <PageHeader title="Materiais" subtitle="Os materiais que você usa sempre, prontos para escolher em cada plano." />

      <div className="page-grid">
        <section className="card panel">
          <div className="panel__header">
            <h2 className="panel__title">Seus materiais</h2>
            <span className="panel__meta">
              {isCloud ? (
                <>
                  <Cloud size={14} aria-hidden="true" /> Na nuvem
                </>
              ) : (
                <>
                  <Smartphone size={14} aria-hidden="true" /> Neste aparelho
                </>
              )}
            </span>
          </div>

          {isCloud && library.deviceOnlyCount > 0 && (
            <div className="panel__notice">
              <p>
                {library.deviceOnlyCount === 1
                  ? 'Há 1 material salvo só neste aparelho.'
                  : `Há ${library.deviceOnlyCount} materiais salvos só neste aparelho.`}
              </p>
              <Button variant="secondary" icon={<CloudUpload size={16} />} loading={moving} loadingLabel="Enviando..." onClick={() => void handleMove()}>
                Levar para a nuvem
              </Button>
            </div>
          )}

          {library.error && <p className="field-error">{library.error}</p>}

          {library.loading ? (
            <p className="panel__empty">Carregando...</p>
          ) : library.materials.length === 0 ? (
            <p className="panel__empty">Nenhum material ainda. Cadastre o primeiro aqui ou toque em "Salvar este material" dentro de um plano.</p>
          ) : (
            <ul className="row-list">
              {library.materials.map((material) => (
                <li key={material.id} className="row-list__item">
                  <span className="row-list__button row-list__button--static">
                    {material.kind === 'linear' ? <Columns3 size={16} aria-hidden="true" /> : <LayoutGrid size={16} aria-hidden="true" />}
                    <span>
                      <strong>{material.name}</strong>
                      <small>{describeMaterial(material)}</small>
                    </span>
                  </span>
                  <IconButton icon={<Trash2 size={16} />} label={`Apagar ${material.name}`} variant="danger" onClick={() => void handleDelete(material.id)} />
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
              <NumberField id="material-stock-length" label="Comprimento da barra" unit="mm" value={stockLength} onChange={setStockLength} min={1} />
            ) : (
              <div className="dimension-pair">
                <NumberField id="material-sheet-width" label="Largura da chapa" unit="mm" value={sheetWidth} onChange={setSheetWidth} min={1} />
                <NumberField id="material-sheet-length" label="Comprimento da chapa" unit="mm" value={sheetLength} onChange={setSheetLength} min={1} />
              </div>
            )}
            <NumberField id="material-kerf" label="Espessura do corte" unit="mm" value={kerf} onChange={setKerf} min={0} />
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

      <LeftoversPanel />

      {!isCloud && (
        <section className="card panel">
          <div className="panel__header">
            <h2 className="panel__title">
              <Cloud size={18} aria-hidden="true" /> Materiais na nuvem
            </h2>
            <span className="badge-premium">
              <Crown size={12} aria-hidden="true" /> Premium
            </span>
          </div>
          <p className="panel__hint">
            Hoje a lista fica só neste navegador, com até {LOCAL_MATERIAL_LIMIT} materiais. Com o Premium ela vai para a sua conta e aparece
            em qualquer celular ou computador.
            {IS_PREVIEW && ' Nesta prévia a nuvem não está ligada.'}
          </p>
          <div className="panel__actions">
            <Button variant="secondary" icon={<Crown size={16} />} onClick={premium.openPremium}>
              Conhecer o Premium
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}
