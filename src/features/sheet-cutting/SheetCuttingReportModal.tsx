import { Printer, X } from 'lucide-react'
import { useState } from 'react'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { sheetPieceLabels } from '../labels/pieceLabels'
import { PieceLabelsSheet } from '../labels/PieceLabelsSheet'
import { Button } from '../../components/ui/Button'
import { IconButton } from '../../components/ui/IconButton'
import { Modal } from '../../components/ui/Modal'
import { IS_PREVIEW } from '../../premium/config'
import type { SheetCuttingOrder } from '../../domain/sheet-cutting/types'
import { SheetCuttingReport } from './SheetCuttingReport'

interface SheetCuttingReportModalProps {
  open: boolean
  order: SheetCuttingOrder
  onClose: () => void
}

export function SheetCuttingReportModal({ open, order, onClose }: SheetCuttingReportModalProps) {
  const [view, setView] = useState<'report' | 'labels'>('report')
  return (
    <Modal open={open} onClose={onClose} labelledBy="sheet-cutting-report-title" variant="sheet">
      <div className="report-modal">
        <div className="report-modal__toolbar no-print">
          <h2 id="sheet-cutting-report-title" className="report-modal__toolbar-title">
            Relatório de corte de chapas
          </h2>
          <SegmentedControl
            value={view}
            options={[
              { value: 'report', label: 'Relatório' },
              { value: 'labels', label: 'Etiquetas' },
            ]}
            onChange={setView}
            ariaLabel="O que imprimir"
          />
          <div className="report-modal__toolbar-actions">
            <Button variant="primary" icon={<Printer size={16} />} onClick={() => window.print()}>
              Imprimir / Salvar PDF
            </Button>
            <IconButton icon={<X size={18} />} label="Fechar relatório" onClick={onClose} />
          </div>
        </div>
        {IS_PREVIEW && (
          <p className="report-modal__preview-note no-print">Nesta prévia o navegador não deixa imprimir. No site publicado, o botão abre a impressão e o "Salvar como PDF".</p>
        )}
        <div className="report-modal__scroll-area">
          {view === 'report' ? <SheetCuttingReport order={order} /> : <PieceLabelsSheet labels={sheetPieceLabels(order)} orderName={order.name} />}
        </div>
      </div>
    </Modal>
  )
}
