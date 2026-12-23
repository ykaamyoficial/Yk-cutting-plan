import { PackagePlus, Plus, Recycle, Trash2 } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { IconButton } from '../components/ui/IconButton'
import { NumberField } from '../components/ui/NumberField'
import { createId } from '../shared/utils/id'
import { leftoversForPlan, useLeftovers, type LeftoverKind } from './leftovers'

/** A typed row: bars use only lengthMm; sheets use widthMm and lengthMm. */
export interface EditableStock {
  id: string
  widthMm?: number | null
  lengthMm: number | null
  quantity: number | null
  kind: 'new' | 'leftover'
  /** Id of the saved leftover this row was taken from (to take it off the list after the cut). */
  sourceId?: string
}

interface ExtraStocksEditorProps<T extends EditableStock> {
  kind: LeftoverKind
  material: string
  stocks: T[]
  onChange: (stocks: T[]) => void
}

/**
 * Leftovers to use first and other new sizes, for one plan. Typing them is free;
 * "Usar sobras guardadas" brings in the pieces saved after earlier cuts.
 */
export function ExtraStocksEditor<T extends EditableStock>({ kind, material, stocks, onChange }: ExtraStocksEditorProps<T>) {
  const { leftovers } = useLeftovers()
  const available = leftoversForPlan(leftovers, kind, material).filter((item) => !stocks.some((s) => s.sourceId === item.id))
  const isSheet = kind === 'sheet'

  const update = (id: string, partial: Partial<EditableStock>) => onChange(stocks.map((s) => (s.id === id ? ({ ...s, ...partial } as T) : s)))
  const add = (stockKind: 'new' | 'leftover') =>
    onChange([...stocks, { id: createId(), kind: stockKind, lengthMm: null, quantity: stockKind === 'leftover' ? 1 : null, ...(isSheet ? { widthMm: null } : {}) } as T])
  const useSaved = () =>
    onChange([
      ...stocks,
      ...available.map(
        (item) =>
          ({
            id: createId(),
            kind: 'leftover',
            lengthMm: item.lengthMm,
            quantity: item.quantity,
            sourceId: item.id,
            ...(isSheet ? { widthMm: item.widthMm } : {}),
          }) as T,
      ),
    ])

  return (
    <div className="extra-stocks">
      <p className="extra-stocks__hint">
        {isSheet
          ? 'O plano usa as sobras antes de abrir chapa nova. A chapa principal precisa ser a maior.'
          : 'O plano usa as sobras antes de abrir barra nova. A barra principal precisa ser a maior.'}
      </p>
      {stocks.length > 0 && (
        <div className="extra-stocks__rows">
          {stocks.map((stock) => (
            <div key={stock.id} className={`extra-stock${isSheet ? ' extra-stock--sheet' : ''}`}>
              <button
                type="button"
                title={stock.kind === 'leftover' ? 'Toque para trocar por tamanho novo' : 'Toque para trocar por sobra'}
                className={`extra-stock__kind extra-stock__kind--${stock.kind}`}
                onClick={() => update(stock.id, stock.kind === 'leftover' ? { kind: 'new', quantity: null, sourceId: undefined } : { kind: 'leftover', quantity: 1 })}
                aria-label={stock.kind === 'leftover' ? 'Sobra. Toque para trocar por tamanho novo' : 'Tamanho novo. Toque para trocar por sobra'}
              >
                {stock.kind === 'leftover' ? 'Sobra' : 'Nova'}
              </button>
              {isSheet && (
                <NumberField label="Largura (mm)" value={stock.widthMm ?? null} onChange={(value) => update(stock.id, { widthMm: value })} placeholder="0" min={1} />
              )}
              <NumberField label="Comprimento (mm)" value={stock.lengthMm} onChange={(value) => update(stock.id, { lengthMm: value })} placeholder="0" min={1} />
              {stock.kind === 'leftover' ? (
                <NumberField label="Qtd." value={stock.quantity} onChange={(value) => update(stock.id, { quantity: value })} placeholder="0" min={1} />
              ) : (
                <span className="extra-stock__unlimited">à vontade</span>
              )}
              <IconButton icon={<Trash2 size={18} />} label="Remover" variant="danger" onClick={() => onChange(stocks.filter((s) => s.id !== stock.id))} />
            </div>
          ))}
        </div>
      )}
      <div className="extra-stocks__actions">
        <Button variant="secondary" icon={<Recycle size={16} />} onClick={() => add('leftover')}>
          Sobra
        </Button>
        <Button variant="secondary" icon={<Plus size={16} />} onClick={() => add('new')}>
          {isSheet ? 'Outro tamanho de chapa' : 'Outro tamanho de barra'}
        </Button>
        {available.length > 0 && (
          <Button variant="secondary" icon={<PackagePlus size={16} />} onClick={useSaved}>
            Usar sobras guardadas ({available.reduce((sum, item) => sum + item.quantity, 0)})
          </Button>
        )}
      </div>
    </div>
  )
}
