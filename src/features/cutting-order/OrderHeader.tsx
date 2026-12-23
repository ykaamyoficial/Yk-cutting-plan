import { FilePlus2, Save } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { IconButton } from '../../components/ui/IconButton'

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
      <div className="order-bar">
        <label className="order-bar__field" htmlFor="order-name">
          <span className="order-bar__label">Ordem</span>
          <input
            id="order-name"
            aria-label="Nome da ordem"
            type="text"
            className="form-control"
            placeholder="Nome da ordem, ex.: Armário Silva"
            value={orderName}
            onChange={(event) => onOrderNameChange(event.target.value)}
          />
        </label>
        {onSaveOrder && (
          <Button variant="secondary" icon={<Save size={18} />} onClick={onSaveOrder} className="order-bar__save" aria-label="Salvar ordem">
            Salvar
          </Button>
        )}
        <IconButton icon={<FilePlus2 size={18} />} label="Nova ordem" onClick={() => setConfirmNewOpen(true)} className="order-bar__new" />
      </div>
      {savedMessage && (
        <p className="order-bar__status" role="status">
          {savedMessage}
        </p>
      )}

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
