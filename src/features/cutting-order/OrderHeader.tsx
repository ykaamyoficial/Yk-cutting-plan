import { FilePlus2, FileText, Ruler } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'

interface OrderHeaderProps {
  orderName: string
  onOrderNameChange: (value: string) => void
  canGenerateReport: boolean
  onGenerateReport: () => void
  onStartNewOrder: () => void
}

export function OrderHeader({
  orderName,
  onOrderNameChange,
  canGenerateReport,
  onGenerateReport,
  onStartNewOrder,
}: OrderHeaderProps) {
  const [confirmNewOpen, setConfirmNewOpen] = useState(false)

  return (
    <>
      <header className="app-header">
        <div className="app-header__title-group">
          <span className="app-header__icon" aria-hidden="true">
            <Ruler size={22} />
          </span>
          <div>
            <h1>Plano de Corte</h1>
            <p className="app-header__subtitle">
              Crie planos de corte rápidos, organizados e fáceis de executar.
            </p>
          </div>
        </div>

        {canGenerateReport && (
          <Button variant="primary" icon={<FileText size={18} />} onClick={onGenerateReport}>
            Gerar relatório
          </Button>
        )}
      </header>

      <div className="card order-card">
        <div className="order-card__header">
          <p className="order-card__eyebrow">Ordem de corte</p>
          <Button variant="secondary" icon={<FilePlus2 size={16} />} onClick={() => setConfirmNewOpen(true)}>
            Nova ordem
          </Button>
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
        <p className="order-card__hint">
          Use um nome para identificar este relatório. Seu trabalho fica salvo neste navegador automaticamente.
        </p>
      </div>

      <ConfirmDialog
        open={confirmNewOpen}
        title="Começar uma nova ordem?"
        description="Todos os planos de barras e de chapas desta ordem serão apagados. Gere o relatório antes se precisar dele."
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
