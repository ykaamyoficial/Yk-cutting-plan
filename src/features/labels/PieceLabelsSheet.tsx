import { readSettings } from '../../settings/settings'
import type { PieceLabel } from './pieceLabels'

interface PieceLabelsSheetProps {
  labels: PieceLabel[]
  orderName: string
}

/**
 * Labels to print on A4 sticker sheets of 3 columns × 8 rows (63,5 × 33,9 mm each).
 * Each has a box to tick when the piece is cut, so the sheet doubles as a checklist.
 */
export function PieceLabelsSheet({ labels, orderName }: PieceLabelsSheetProps) {
  const company = readSettings().companyName.trim()
  if (labels.length === 0) {
    return <p className="panel__empty">Calcule um plano para gerar as etiquetas.</p>
  }
  return (
    <div className="labels-sheet" aria-label={`${labels.length} etiquetas`}>
      {labels.map((label) => (
        <div className="piece-label" key={label.key}>
          <div className="piece-label__top">
            <strong className="piece-label__name">{label.name || 'Peça'}</strong>
            <span className="piece-label__check" aria-hidden="true" />
          </div>
          <div className="piece-label__size">{label.size}</div>
          <div className="piece-label__meta">
            {[label.material || 'Material sem nome', `${label.source} · plano ${label.planNumber}`].join(' · ')}
          </div>
          {(orderName || company) && <div className="piece-label__meta">{[orderName, company].filter(Boolean).join(' · ')}</div>}
        </div>
      ))}
    </div>
  )
}
