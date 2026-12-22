import { CloudUpload, FolderOpen, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { IconButton } from '../components/ui/IconButton'
import { Modal } from '../components/ui/Modal'
import { supabase } from './supabaseClient'

export type OrderKind = 'linear' | 'sheet'

interface SavedOrderRow {
  id: string
  name: string
  kind: OrderKind
  updated_at: string
  data: unknown
}

interface SavedOrdersModalProps<TOrder> {
  open: boolean
  onClose: () => void
  kind: OrderKind
  currentName: string
  currentOrder: TOrder
  isValidOrder: (value: unknown) => value is TOrder
  onOpenOrder: (name: string, order: TOrder) => void
}

const KIND_LABEL: Record<OrderKind, string> = { linear: 'barras', sheet: 'chapas' }

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Premium: save the current order online and open it again on any device. */
export function SavedOrdersModal<TOrder>({
  open,
  onClose,
  kind,
  currentName,
  currentOrder,
  isValidOrder,
  onOpenOrder,
}: SavedOrdersModalProps<TOrder>) {
  const [rows, setRows] = useState<SavedOrderRow[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    const { data, error } = await supabase
      .from('saved_orders')
      .select('id, name, kind, updated_at, data')
      .eq('kind', kind)
      .order('updated_at', { ascending: false })
      .limit(100)
    setLoading(false)
    if (error) setMessage('Não consegui carregar suas ordens. Confira a internet e tente de novo.')
    else setRows((data ?? []) as SavedOrderRow[])
  }, [kind])

  useEffect(() => {
    if (open) {
      setMessage(null)
      void load()
    }
  }, [open, load])

  async function handleSave() {
    if (!supabase) return
    setSaving(true)
    const name = currentName.trim() || `Ordem de ${KIND_LABEL[kind]} sem nome`
    const existing = rows.find((row) => row.name === name)
    const payload = { kind, name, data: currentOrder, updated_at: new Date().toISOString() }
    const { error } = existing
      ? await supabase.from('saved_orders').update(payload).eq('id', existing.id)
      : await supabase.from('saved_orders').insert(payload)
    setSaving(false)
    setMessage(error ? 'Não consegui salvar. Tente de novo.' : `"${name}" salva na nuvem.`)
    if (!error) void load()
  }

  async function handleDelete(row: SavedOrderRow) {
    if (!supabase) return
    if (!window.confirm(`Apagar a ordem "${row.name}" da nuvem?`)) return
    const { error } = await supabase.from('saved_orders').delete().eq('id', row.id)
    if (error) setMessage('Não consegui apagar. Tente de novo.')
    else setRows((prev) => prev.filter((item) => item.id !== row.id))
  }

  function handleOpen(row: SavedOrderRow) {
    if (!isValidOrder(row.data)) {
      setMessage('Essa ordem está num formato antigo e não pode ser aberta.')
      return
    }
    onOpenOrder(row.name, row.data)
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="saved-orders-title" variant="dialog">
      <div className="premium-modal">
        <div className="premium-modal__top">
          <h2 id="saved-orders-title" className="premium-modal__title">
            Minhas ordens de {KIND_LABEL[kind]}
          </h2>
          <IconButton icon={<X size={18} />} label="Fechar" onClick={onClose} />
        </div>

        <Button variant="primary" icon={<CloudUpload size={16} />} onClick={handleSave} loading={saving} loadingLabel="Salvando...">
          Salvar a ordem atual na nuvem
        </Button>
        {message && <p className="premium-modal__note">{message}</p>}

        {loading ? (
          <p className="premium-modal__note">Carregando...</p>
        ) : rows.length === 0 ? (
          <p className="premium-modal__note">Nenhuma ordem salva ainda.</p>
        ) : (
          <ul className="saved-list">
            {rows.map((row) => (
              <li key={row.id} className="saved-list__item">
                <button type="button" className="saved-list__open" onClick={() => handleOpen(row)}>
                  <FolderOpen size={16} aria-hidden="true" />
                  <span>
                    <strong>{row.name}</strong>
                    <small>Salva em {formatWhen(row.updated_at)}</small>
                  </span>
                </button>
                <IconButton
                  icon={<Trash2 size={16} />}
                  label={`Apagar ${row.name}`}
                  variant="danger"
                  onClick={() => void handleDelete(row)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
