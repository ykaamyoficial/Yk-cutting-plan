import { Check, Copy, FileSpreadsheet, MessageCircle, Share2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { IconButton } from '../../components/ui/IconButton'
import { Modal } from '../../components/ui/Modal'
import { Switch } from '../../components/ui/Switch'
import { prepareFileSaving, saveFile } from '../../shared/saveFile'
import { shopListCsv, shopListFileName, shopListText, type ShopList } from './shopList'

interface ShopListModalProps {
  open: boolean
  list: ShopList
  onClose: () => void
}

/**
 * The list to send to the timber shop. Nothing goes out by itself: WhatsApp opens with the
 * message ready and the person picks who gets it; the spreadsheet is saved on the device.
 */
export function ShopListModal({ open, list, onClose }: ShopListModalProps) {
  const [withPieces, setWithPieces] = useState(true)
  const [note, setNote] = useState<string | null>(null)
  const text = useMemo(() => shopListText(list, { pieces: withPieces }), [list, withPieces])
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  useEffect(() => {
    if (open) {
      setNote(null)
      prepareFileSaving()
    }
  }, [open])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setNote('Lista copiada. Cole na conversa com a loja.')
    } catch {
      setNote('Não consegui copiar aqui. Selecione o texto da lista e copie.')
    }
  }

  async function handleShare() {
    try {
      await navigator.share({ text })
    } catch {
      /* the person closed the share window */
    }
  }

  async function handleSpreadsheet() {
    const result = await saveFile(shopListFileName(list), shopListCsv(list), 'text/csv;charset=utf-8')
    if (result === 'saved') setNote('Planilha baixada. Ela abre no Excel e no Google Planilhas.')
    else if (result === 'failed') setNote('Não consegui baixar a planilha neste navegador.')
  }

  const empty = list.materials.length === 0

  return (
    <Modal open={open} onClose={onClose} labelledBy="shop-list-title" variant="dialog">
      <div className="premium-modal shop-list">
        <div className="premium-modal__top">
          <h2 id="shop-list-title" className="premium-modal__title">
            Lista para a loja
          </h2>
          <IconButton icon={<X size={18} />} label="Fechar" onClick={onClose} />
        </div>
        {empty ? (
          <p className="premium-modal__hint">Calcule ao menos um plano para montar a lista.</p>
        ) : (
          <>
            <p className="premium-modal__hint">
              Material para comprar{list.kind === 'sheet' ? ', fita' : ''} e as peças, prontos para mandar à madeireira. Nada é enviado sozinho.
            </p>
            <Switch id="shop-list-pieces" checked={withPieces} onChange={setWithPieces} label="Incluir as peças para a loja cortar" />
            <pre className="shop-list__text" aria-label="Texto da lista">
              {text.split('\n').map((line, index) => {
                const bold = /^\*(.+)\*$/.exec(line)
                return (
                  <span key={index}>
                    {bold ? <strong>{bold[1]}</strong> : line}
                    {'\n'}
                  </span>
                )
              })}
            </pre>
            <div className="shop-list__actions">
              <a
                className="btn btn--primary"
                href={`https://wa.me/?text=${encodeURIComponent(text)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setNote('O WhatsApp abre com a mensagem pronta. Você escolhe para quem mandar.')}
              >
                <MessageCircle size={18} />
                <span>Abrir no WhatsApp</span>
              </a>
              <Button variant="secondary" icon={note?.startsWith('Lista copiada') ? <Check size={16} /> : <Copy size={16} />} onClick={handleCopy}>
                Copiar texto
              </Button>
              {canShare && (
                <Button variant="secondary" icon={<Share2 size={16} />} onClick={handleShare}>
                  Compartilhar
                </Button>
              )}
              <Button variant="secondary" icon={<FileSpreadsheet size={16} />} onClick={handleSpreadsheet}>
                Baixar planilha
              </Button>
            </div>
            {note && (
              <p className="premium-modal__note" role="status">
                {note}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
