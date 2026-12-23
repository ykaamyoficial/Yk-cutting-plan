import { Crown, MessageCircle, Printer, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { IconButton } from '../../components/ui/IconButton'
import { Modal } from '../../components/ui/Modal'
import { NumberField } from '../../components/ui/NumberField'
import type { CuttingOrder } from '../../domain/cutting/types'
import type { SheetCuttingOrder } from '../../domain/sheet-cutting/types'
import { IS_PREVIEW } from '../../premium/config'
import { readSettings } from '../../settings/settings'
import { formatMoney } from './planCost'
import { buildQuote, quoteText, readQuoteDetails, saveQuoteDetails, type QuoteDetails } from './quote'

interface QuoteModalProps {
  open: boolean
  kind: 'sheet' | 'linear'
  order: SheetCuttingOrder | CuttingOrder
  /** Shown when this is only a preview of the Premium feature. */
  previewOnly: boolean
  onClose: () => void
}

/** Quote for the client with the company's name. Premium. Nothing is sent by itself. */
export function QuoteModal({ open, kind, order, previewOnly, onClose }: QuoteModalProps) {
  const [details, setDetails] = useState<QuoteDetails>(readQuoteDetails)
  const settings = readSettings()
  const today = useMemo(() => new Date(), [])
  const quote = useMemo(() => buildQuote(kind, order, details), [kind, order, details])
  const company = { name: settings.companyName, phone: settings.companyPhone }
  const text = quoteText(quote, details, company, today)

  useEffect(() => saveQuoteDetails(details), [details])

  function update(change: Partial<QuoteDetails>) {
    setDetails((current) => ({ ...current, ...change }))
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="quote-title" variant="sheet">
      <div className="report-modal">
        <div className="report-modal__toolbar no-print">
          <h2 id="quote-title" className="report-modal__toolbar-title">
            Orçamento
          </h2>
          <span className="badge-premium">
            <Crown size={12} aria-hidden="true" /> {previewOnly ? 'Prévia do Premium' : 'Premium'}
          </span>
          <div className="report-modal__toolbar-actions">
            <Button variant="primary" icon={<Printer size={16} />} onClick={() => window.print()} disabled={quote.lines.length === 0}>
              Imprimir / PDF
            </Button>
            <IconButton icon={<X size={18} />} label="Fechar orçamento" onClick={onClose} />
          </div>
        </div>
        {IS_PREVIEW && (
          <p className="report-modal__preview-note no-print">Nesta prévia o navegador não deixa imprimir. No site publicado, o botão abre a impressão e o "Salvar como PDF".</p>
        )}
        <div className="report-modal__scroll-area">
          <div className="quote-form no-print">
            <label className="field quote-form__wide" htmlFor="quote-client">
              <span className="field__label">Cliente</span>
              <div className="form-control-wrapper">
                <input
                  id="quote-client"
                  className="form-control"
                  placeholder="Ex.: Ana Souza"
                  maxLength={120}
                  value={details.clientName}
                  onChange={(event) => update({ clientName: event.target.value })}
                />
              </div>
            </label>
            <NumberField label="Mão de obra" unit="R$" min={0} decimal placeholder="Ex.: 450" value={details.laborCost} onChange={(laborCost) => update({ laborCost })} />
            <NumberField label="Margem sobre o material" unit="%" min={0} decimal placeholder="Ex.: 30" value={details.markupPercent} onChange={(markupPercent) => update({ markupPercent })} />
            <NumberField label="Validade" unit="dias" min={0} placeholder="7" value={details.validityDays} onChange={(validityDays) => update({ validityDays })} />
            <label className="field quote-form__wide" htmlFor="quote-notes">
              <span className="field__label">Observações</span>
              <textarea
                id="quote-notes"
                className="form-control"
                rows={2}
                maxLength={600}
                placeholder="Ex.: Entrega em 10 dias. 50% na aprovação."
                value={details.notes}
                onChange={(event) => update({ notes: event.target.value })}
              />
            </label>
            <p className="quote-form__hint quote-form__wide">
              A margem entra no preço do material e não aparece para o cliente.
              {!settings.companyName.trim() && ' Coloque o nome da empresa em Conta para ele sair no topo.'}
              {quote.plansWithoutPrice.length > 0 && ` Sem preço, fora do orçamento: ${quote.plansWithoutPrice.join(', ')}.`}
            </p>
            {quote.lines.length > 0 && (
              <a
                className="btn btn--secondary quote-form__wide"
                href={`https://wa.me/?text=${encodeURIComponent(text)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={18} />
                <span>Abrir no WhatsApp</span>
              </a>
            )}
          </div>

          {quote.lines.length === 0 ? (
            <p className="quote-empty no-print">Digite o preço da {kind === 'sheet' ? 'chapa' : 'barra'} em Custo, dentro do plano, para montar o orçamento.</p>
          ) : (
            <div className="report quote">
              <header className="quote__header">
                <div>
                  {company.name.trim() && <p className="quote__company">{company.name.trim()}</p>}
                  {company.phone.trim() && <p className="quote__phone">{company.phone.trim()}</p>}
                </div>
                <div className="quote__title">
                  <h1>ORÇAMENTO</h1>
                  <p>{today.toLocaleDateString('pt-BR')}</p>
                </div>
              </header>
              {details.clientName.trim() && (
                <p className="quote__client">
                  Para: <strong>{details.clientName.trim()}</strong>
                </p>
              )}
              {order.name.trim() && <p className="quote__client">Serviço: {order.name.trim()}</p>}
              <table className="report__table quote__table">
                <thead>
                  <tr>
                    <th>Descrição</th>
                    <th>Qtd.</th>
                    <th>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {quote.lines.map((line, index) => (
                    <tr key={index} className="report__table-row">
                      <td>{line.description}</td>
                      <td>{line.quantity}</td>
                      <td className="quote__money">{formatMoney(line.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}>Total</td>
                    <td className="quote__money">{formatMoney(quote.total)}</td>
                  </tr>
                </tfoot>
              </table>
              {(details.validityDays ?? 0) > 0 && (
                <p className="quote__validity">
                  Válido por {details.validityDays} {details.validityDays === 1 ? 'dia' : 'dias'}.
                </p>
              )}
              {details.notes.trim() && <p className="quote__notes">{details.notes.trim()}</p>}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
