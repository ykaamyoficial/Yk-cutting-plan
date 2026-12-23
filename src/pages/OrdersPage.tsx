import { Cloud, Crown, FolderOpen, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { IconButton } from '../components/ui/IconButton'
import type { CuttingOrder } from '../domain/cutting/types'
import type { SheetCuttingOrder } from '../domain/sheet-cutting/types'
import { countFilledPlans, LOCAL_ORDER_LIMIT, type LocalSavedOrder } from '../orders/localOrders'
import { IS_PREVIEW } from '../premium/config'
import { usePremium } from '../premium/premiumState'
import { SavedOrdersModal } from '../premium/SavedOrdersModal'
import { isOrderLike } from '../shared/hooks/usePersistentState'
import { PageHeader } from './PageHeader'

interface OrdersPageProps {
  savedOrders: LocalSavedOrder[]
  currentName: string
  onSaveCurrent: () => void
  onOpenOrder: (order: LocalSavedOrder) => void
  onDeleteOrder: (id: string) => void
  linearOrder: CuttingOrder
  sheetOrder: SheetCuttingOrder
  onOpenCloudLinear: (name: string, order: CuttingOrder) => void
  onOpenCloudSheet: (name: string, order: SheetCuttingOrder) => void
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function describe(order: LocalSavedOrder): string {
  const bars = countFilledPlans(order.linear)
  const sheets = countFilledPlans(order.sheet)
  const parts = []
  if (bars > 0) parts.push(`${bars} ${bars === 1 ? 'plano de barras' : 'planos de barras'}`)
  if (sheets > 0) parts.push(`${sheets} ${sheets === 1 ? 'plano de chapas' : 'planos de chapas'}`)
  return parts.length > 0 ? parts.join(' e ') : 'Sem peças lançadas'
}

export function OrdersPage({
  savedOrders,
  currentName,
  onSaveCurrent,
  onOpenOrder,
  onDeleteOrder,
  linearOrder,
  sheetOrder,
  onOpenCloudLinear,
  onOpenCloudSheet,
}: OrdersPageProps) {
  const premium = usePremium()
  const [toDelete, setToDelete] = useState<LocalSavedOrder | null>(null)
  const [cloudKind, setCloudKind] = useState<'linear' | 'sheet' | null>(null)

  function openCloud(kind: 'linear' | 'sheet') {
    if (premium.isPremium) setCloudKind(kind)
    else premium.openPremium()
  }

  return (
    <div className="page">
      <PageHeader
        title="Ordens"
        subtitle="Guarde as ordens de corte para abrir e reaproveitar depois."
        actions={
          <Button variant="primary" icon={<Save size={16} />} onClick={onSaveCurrent}>
            Salvar ordem atual
          </Button>
        }
      />

      <section className="card panel">
        <div className="panel__header">
          <h2 className="panel__title">Neste aparelho</h2>
          <span className="panel__meta">
            {savedOrders.length} de {LOCAL_ORDER_LIMIT}
          </span>
        </div>
        <p className="panel__hint">
          Ficam salvas só neste navegador. A ordem atual{currentName.trim() ? `, "${currentName.trim()}",` : ''} é salva com os
          planos de barras e de chapas juntos.
        </p>
        {savedOrders.length === 0 ? (
          <p className="panel__empty">Nenhuma ordem salva ainda.</p>
        ) : (
          <ul className="row-list">
            {savedOrders.map((order) => (
              <li key={order.id} className="row-list__item">
                <button type="button" className="row-list__button" onClick={() => onOpenOrder(order)}>
                  <FolderOpen size={16} aria-hidden="true" />
                  <span>
                    <strong>{order.name}</strong>
                    <small>
                      {describe(order)} · {formatWhen(order.savedAt)}
                    </small>
                  </span>
                </button>
                <IconButton icon={<Trash2 size={16} />} label={`Apagar ${order.name}`} variant="danger" onClick={() => setToDelete(order)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card panel">
        <div className="panel__header">
          <h2 className="panel__title">
            <Cloud size={18} aria-hidden="true" /> Na nuvem
          </h2>
          {!premium.isPremium && (
            <span className="badge-premium">
              <Crown size={12} aria-hidden="true" /> Premium
            </span>
          )}
        </div>
        <p className="panel__hint">
          Com o Premium, suas ordens ficam na sua conta e abrem em qualquer celular ou computador.
          {IS_PREVIEW && ' Nesta prévia a nuvem não está ligada.'}
        </p>
        <div className="panel__actions">
          <Button variant="secondary" onClick={() => openCloud('linear')}>
            Ordens de barras na nuvem
          </Button>
          <Button variant="secondary" onClick={() => openCloud('sheet')}>
            Ordens de chapas na nuvem
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={toDelete !== null}
        title="Apagar esta ordem?"
        description={toDelete ? `"${toDelete.name}" sai da lista deste aparelho. A ordem que está aberta em Cortes não muda.` : ''}
        confirmLabel="Apagar"
        destructive
        onConfirm={() => {
          if (toDelete) onDeleteOrder(toDelete.id)
          setToDelete(null)
        }}
        onCancel={() => setToDelete(null)}
      />

      <SavedOrdersModal
        open={cloudKind === 'linear'}
        onClose={() => setCloudKind(null)}
        kind="linear"
        currentName={currentName}
        currentOrder={linearOrder}
        isValidOrder={(value): value is CuttingOrder => isOrderLike(value)}
        onOpenOrder={onOpenCloudLinear}
      />
      <SavedOrdersModal
        open={cloudKind === 'sheet'}
        onClose={() => setCloudKind(null)}
        kind="sheet"
        currentName={currentName}
        currentOrder={sheetOrder}
        isValidOrder={(value): value is SheetCuttingOrder => isOrderLike(value)}
        onOpenOrder={onOpenCloudSheet}
      />
    </div>
  )
}
