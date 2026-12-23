import { ClipboardPaste, Plus, Ruler, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { IconButton } from '../../components/ui/IconButton'
import { NumberField } from '../../components/ui/NumberField'
import type { CuttingItem } from '../../domain/cutting/types'
import type { ItemValidation } from '../../domain/cutting/validation'
import { DURATION_FAST } from '../../shared/motion'

interface CuttingItemsTableProps {
  items: CuttingItem[]
  itemErrors: Map<string, ItemValidation>
  autoFocusItemId: string | null
  onAutoFocusHandled: () => void
  onUpdateItem: (itemId: string, partial: Partial<Omit<CuttingItem, 'id'>>) => void
  onRemoveItem: (itemId: string) => void
  onAddItem: () => void
  /** When set, shows the "Colar do Excel" button. */
  onPasteMeasures?: () => void
}

interface CuttingItemRowProps {
  item: CuttingItem
  errors?: ItemValidation
  autoFocus: boolean
  onFocused: () => void
  onUpdateItem: (partial: Partial<Omit<CuttingItem, 'id'>>) => void
  onRemoveItem: () => void
  onEnterOnLastField: () => void
}

function CuttingItemRow({ item, errors, autoFocus, onFocused, onUpdateItem, onRemoveItem, onEnterOnLastField }: CuttingItemRowProps) {
  const lengthInputRef = useRef<HTMLInputElement>(null)
  const quantityInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (autoFocus) {
      lengthInputRef.current?.focus()
      onFocused()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus])

  return (
    <motion.div
      className="item-row item-row--linear"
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
        ref={lengthInputRef}
        value={item.lengthMm}
        onChange={(value) => onUpdateItem({ lengthMm: value })}
        placeholder="0"
        min={1}
        unit="mm"
        ariaLabel="Comprimento da peça em milímetros"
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
      <IconButton
        icon={<Trash2 size={16} />}
        label="Remover medida"
        variant="danger"
        onClick={onRemoveItem}
      />
    </motion.div>
  )
}

export function CuttingItemsTable({
  items,
  itemErrors,
  autoFocusItemId,
  onAutoFocusHandled,
  onUpdateItem,
  onRemoveItem,
  onAddItem,
  onPasteMeasures,
}: CuttingItemsTableProps) {
  return (
    <div className="items-table">
      {items.length > 0 && (
        <div className="items-table__header items-table__header--linear">
          <span className="items-table__name-head">Nome</span>
          <span>Comprimento da peça</span>
          <span>Quantidade</span>
          <span aria-hidden="true"></span>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={<Ruler size={20} />}
          title="Nenhuma medida adicionada."
          description="Adicione o primeiro comprimento que precisa cortar."
        />
      ) : (
        <div className="items-table__rows">
          <AnimatePresence initial={false}>
            {items.map((item, index) => (
              <CuttingItemRow
                key={item.id}
                item={item}
                errors={itemErrors.get(item.id)}
                autoFocus={autoFocusItemId === item.id}
                onFocused={onAutoFocusHandled}
                onUpdateItem={(partial) => onUpdateItem(item.id, partial)}
                onRemoveItem={() => onRemoveItem(item.id)}
                onEnterOnLastField={() => {
                  // Enter on the quantity of the last row starts the next measure,
                  // so a list can be typed without touching the mouse.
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
