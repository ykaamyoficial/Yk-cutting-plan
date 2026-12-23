import { Printer, X } from 'lucide-react'
import { useState } from 'react'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { barPieceLabels } from '../labels/pieceLabels'
import { PieceLabelsSheet } from '../labels/PieceLabelsSheet'
import { IconButton } from '../../components/ui/IconButton'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { IS_PREVIEW } from '../../premium/config'
import type { CuttingOrder } from '../../domain/cutting/types'
import { CuttingReport } from './CuttingReport'

interface CuttingReportModalProps {
  open: boolean
  order: CuttingOrder
  onClose: () => void
}

export function CuttingReportModal({ open, order, onClose }: CuttingReportModalProps) {
  const [view, setView] = useState<'report' | 'labels'>('report')
  return (
    <Modal open={open} onClose={onClose} labelledBy="cutting-report-title" variant="sheet">
      <div className="report-modal">
        <div className="report-modal__toolbar no-print">
          <h2 id="cutting-report-title" className="report-modal__toolbar-title">
            Relatório de corte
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
          {view === 'report' ? <CuttingReport order={order} /> : <PieceLabelsSheet labels={barPieceLabels(order)} orderName={order.name} />}
        </div>
      </div>
    </Modal>
  )
}
