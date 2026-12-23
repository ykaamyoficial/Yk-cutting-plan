import { FilePlus2, Save } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'

interface OrderHeaderProps {
  orderName: string
  onOrderNameChange: (value: string) => void
  onStartNewOrder: () => void
  /** Saves the whole order in the list of orders on this device. */
  onSaveOrder?: () => void
  savedMessage?: string | null
}

export function OrderHeader({ orderName, onOrderNameChange, onStartNewOrder, onSaveOrder, savedMessage }: OrderHeaderProps) {
  const [confirmNewOpen, setConfirmNewOpen] = useState(false)

  return (
    <>
      <div className="card order-card">
        <div className="order-card__header">
          <p className="order-card__eyebrow">Ordem de corte</p>
          <div className="order-card__buttons">
            {onSaveOrder && (
              <Button variant="secondary" icon={<Save size={16} />} onClick={onSaveOrder}>
                Salvar ordem
              </Button>
            )}
            <Button variant="secondary" icon={<FilePlus2 size={16} />} onClick={() => setConfirmNewOpen(true)}>
              Nova ordem
            </Button>
          </div>
        </div>
        <label className="field" htmlFor="order-name">
          <span className="field__label">Nome da ordem</span>
          <div className="form-control-wrapper">
            <input
              id="order-name"
              type="text"
              className="form-control"
              placeholder="Ex.: Estrutura Torre 01"
              value={orderName}
              onChange={(event) => onOrderNameChange(event.target.value)}
            />
          </div>
        </label>
        <p className="order-card__hint" role="status">
          {savedMessage ?? 'Seu trabalho fica salvo neste navegador automaticamente. Use "Salvar ordem" para guardar uma cópia em Ordens.'}
        </p>
      </div>

      <ConfirmDialog
        open={confirmNewOpen}
        title="Começar uma nova ordem?"
        description="Os planos de barras e de chapas desta tela serão apagados. As ordens que você salvou em Ordens continuam lá."
        confirmLabel="Apagar e começar"
        destructive
        onConfirm={() => {
          setConfirmNewOpen(false)
          onStartNewOrder()
        }}
        onCancel={() => setConfirmNewOpen(false)}
      />
    </>
  )
}
