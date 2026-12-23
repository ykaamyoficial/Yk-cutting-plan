import { ClipboardPaste, Plus, Ruler, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { edgesCode } from '../../domain/sheet-cutting/edgeBanding'
import { PieceEdgesEditor } from './PieceEdgesEditor'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { IconButton } from '../../components/ui/IconButton'
import { NumberField } from '../../components/ui/NumberField'
import type { SheetCuttingItem } from '../../domain/sheet-cutting/types'
import type { SheetItemValidation } from '../../domain/sheet-cutting/validation'
import { DURATION_FAST } from '../../shared/motion'

interface SheetItemsTableProps {
  items: SheetCuttingItem[]
  itemErrors: Map<string, SheetItemValidation>
  autoFocusItemId: string | null
  onAutoFocusHandled: () => void
  onUpdateItem: (itemId: string, partial: Partial<Omit<SheetCuttingItem, 'id'>>) => void
  onRemoveItem: (itemId: string) => void
  onAddItem: () => void
  /** When set, shows the "Colar do Excel" button. */
  onPasteMeasures?: () => void
}

interface SheetItemRowProps {
  item: SheetCuttingItem
  errors?: SheetItemValidation
  autoFocus: boolean
  onFocused: () => void
  onUpdateItem: (partial: Partial<Omit<SheetCuttingItem, 'id'>>) => void
  onRemoveItem: () => void
  onEnterOnLastField: () => void
}

function SheetItemRow({ item, errors, autoFocus, onFocused, onUpdateItem, onRemoveItem, onEnterOnLastField }: SheetItemRowProps) {
  const widthInputRef = useRef<HTMLInputElement>(null)
  const lengthInputRef = useRef<HTMLInputElement>(null)
  const quantityInputRef = useRef<HTMLInputElement>(null)
  const [extrasOpen, setExtrasOpen] = useState(false)
  const extrasText = [edgesCode(item.edges) && `Fita ${edgesCode(item.edges)}`, item.grain ? 'veio' : ''].filter(Boolean).join(' · ')

  useEffect(() => {
    if (autoFocus) {
      widthInputRef.current?.focus()
      onFocused()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus])

  return (
    <motion.div
      className="item-row item-row--sheet"
      layout
      initial={{ opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 6, height: 0, marginBottom: 0 }}
      transition={{ duration: DURATION_FAST + 0.08 }}
    >
      <input
        type="text"
        className="form-control item-row__name"
        placeholder="Nome (opcional), ex.: lateral"
        aria-label="Nome da peça"
        maxLength={40}
        value={item.name ?? ''}
        onChange={(event) => onUpdateItem({ name: event.target.value })}
      />
      <NumberField
        ref={widthInputRef}
        value={item.widthMm}
        onChange={(value) => onUpdateItem({ widthMm: value })}
        placeholder="0"
        min={1}
        unit="mm"
        ariaLabel="Largura da peça"
        error={errors?.widthError}
        onEnter={() => lengthInputRef.current?.focus()}
      />
      <NumberField
        ref={lengthInputRef}
        value={item.lengthMm}
        onChange={(value) => onUpdateItem({ lengthMm: value })}
        placeholder="0"
        min={1}
        unit="mm"
        ariaLabel="Comprimento da peça"
        error={errors?.lengthError}
        onEnter={() => quantityInputRef.current?.focus()}
      />
      <NumberField
        ref={quantityInputRef}
        value={item.quantity}
        onChange={(value) => onUpdateItem({ quantity: value })}
        placeholder="0"
        min={1}
        ariaLabel="Quantidade"
        error={errors?.quantityError}
        onEnter={onEnterOnLastField}
      />
      <IconButton icon={<Trash2 size={18} />} label="Remover medida" variant="danger" onClick={onRemoveItem} />
      <button type="button" className={`item-row__extras${extrasText ? ' item-row__extras--set' : ''}`} aria-expanded={extrasOpen} onClick={() => setExtrasOpen((open) => !open)}>
        {extrasText || '+ Fita de borda e veio'}
      </button>
      {extrasOpen && (
        <div className="item-row__extras-panel">
          <PieceEdgesEditor edges={item.edges} grain={item.grain === true} widthMm={item.widthMm} lengthMm={item.lengthMm} onChange={(partial) => onUpdateItem(partial)} />
        </div>
      )}
      {errors?.fitError && <p className="item-row__fit-error">{errors.fitError}</p>}
    </motion.div>
  )
}

export function SheetItemsTable({
  items,
  itemErrors,
  autoFocusItemId,
  onAutoFocusHandled,
  onUpdateItem,
  onRemoveItem,
  onAddItem,
  onPasteMeasures,
}: SheetItemsTableProps) {
  return (
    <div className="items-table">
      {items.length > 0 && (
        <div className="items-table__header items-table__header--sheet">
          <span className="items-table__name-head">Nome</span>
          <span>
            Largura <small>mm</small>
          </span>
          <span>
            Compr. <small>mm</small>
          </span>
          <span>Qtd.</span>
          <span aria-hidden="true"></span>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={<Ruler size={20} />}
          title="Nenhuma medida adicionada."
          description="Adicione o primeiro tamanho de peça que precisa cortar."
        />
      ) : (
        <div className="items-table__rows">
          <AnimatePresence initial={false}>
            {items.map((item, index) => (
              <SheetItemRow
                key={item.id}
                item={item}
                errors={itemErrors.get(item.id)}
                autoFocus={autoFocusItemId === item.id}
                onFocused={onAutoFocusHandled}
                onUpdateItem={(partial) => onUpdateItem(item.id, partial)}
                onRemoveItem={() => onRemoveItem(item.id)}
                onEnterOnLastField={() => {
                  if (index === items.length - 1) onAddItem()
                }}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      <div className="items-table__footer">
        <Button variant="secondary" icon={<Plus size={16} />} onClick={onAddItem} className="items-table__add">
          Adicionar medida
        </Button>
        {onPasteMeasures && (
          <Button variant="ghost" icon={<ClipboardPaste size={16} />} onClick={onPasteMeasures}>
            Colar do Excel
          </Button>
        )}
        <span className="items-table__hint">Dica: aperte Enter na quantidade para ir para a próxima medida.</span>
      </div>
    </div>
  )
}
