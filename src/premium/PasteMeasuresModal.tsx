import { ClipboardPaste, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '../components/ui/Button'
import { IconButton } from '../components/ui/IconButton'
import { Modal } from '../components/ui/Modal'
import {
  parseLinearMeasures,
  parseSheetMeasures,
  type ParsedLinearMeasure,
  type ParsedSheetMeasure,
} from './parseMeasures'

type PasteModalProps =
  | {
      kind: 'linear'
      open: boolean
      onClose: () => void
      onApply: (measures: ParsedLinearMeasure[]) => void
    }
  | {
      kind: 'sheet'
      open: boolean
      onClose: () => void
      onApply: (measures: ParsedSheetMeasure[]) => void
    }

/** Premium: paste a whole list of measures copied from Excel or Google Sheets. */
export function PasteMeasuresModal(props: PasteModalProps) {
  const [text, setText] = useState('')
  const parsed = useMemo(
    () => (props.kind === 'linear' ? parseLinearMeasures(text) : parseSheetMeasures(text)),
    [props.kind, text],
  )

  function handleApply() {
    if (props.kind === 'linear') props.onApply(parsed.measures as ParsedLinearMeasure[])
    else props.onApply(parsed.measures as ParsedSheetMeasure[])
    setText('')
    props.onClose()
  }

  const example = props.kind === 'linear' ? '1200\t5\n850\t3\n430\t12' : '600\t400\t2\n1200\t300\t4'
  const columns = props.kind === 'linear' ? 'comprimento e quantidade' : 'largura, comprimento e quantidade'

  return (
    <Modal open={props.open} onClose={props.onClose} labelledBy="paste-title" variant="dialog">
      <div className="premium-modal">
        <div className="premium-modal__top">
          <h2 id="paste-title" className="premium-modal__title">
            Colar medidas do Excel
          </h2>
          <IconButton icon={<X size={18} />} label="Fechar" onClick={props.onClose} />
        </div>
        <p className="premium-modal__hint">
          Copie as colunas de {columns} na planilha e cole aqui. Uma peça por linha, em milímetros.
        </p>
        <textarea
          className="form-control paste-area"
          rows={8}
          placeholder={example}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Medidas coladas"
        />
        <p className="premium-modal__note">
          {parsed.measures.length} {parsed.measures.length === 1 ? 'medida encontrada' : 'medidas encontradas'}
          {parsed.invalidLines.length > 0 && `. Não entendi as linhas ${parsed.invalidLines.join(', ')}.`}
        </p>
        <Button
          variant="primary"
          icon={<ClipboardPaste size={16} />}
          disabled={parsed.measures.length === 0}
          onClick={handleApply}
        >
          Adicionar ao plano
        </Button>
      </div>
    </Modal>
  )
}
