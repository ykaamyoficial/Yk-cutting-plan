import { Columns3, LayoutGrid, Recycle, Trash2 } from 'lucide-react'
import { IconButton } from '../components/ui/IconButton'
import { formatMm } from '../shared/formatters/formatMm'
import { useLeftovers, type StoredLeftover } from './leftovers'

function size(item: StoredLeftover): string {
  return item.widthMm !== null ? `${item.widthMm} × ${formatMm(item.lengthMm)}` : formatMm(item.lengthMm)
}

/** The leftovers kept in the shop, in this browser. Plans bring them in with "Usar sobras guardadas". */
export function LeftoversPanel() {
  const { leftovers, remove } = useLeftovers()
  const sorted = [...leftovers].sort((a, b) => a.kind.localeCompare(b.kind) || a.material.localeCompare(b.material, 'pt-BR') || b.lengthMm - a.lengthMm)
  return (
    <section className="card panel">
      <div className="panel__header">
        <h2 className="panel__title">
          <Recycle size={18} aria-hidden="true" /> Sobras guardadas
        </h2>
      </div>
      <p className="panel__hint">
        Depois de cortar um plano, toque em "Cortei: atualizar sobras" e as sobras boas entram aqui. Os planos usam estas sobras antes de material
        novo. A lista fica neste aparelho.
      </p>
      {sorted.length === 0 ? (
        <p className="panel__empty">Nenhuma sobra guardada ainda.</p>
      ) : (
        <ul className="row-list">
          {sorted.map((item) => (
            <li key={item.id} className="row-list__item">
              <span className="row-list__button row-list__button--static">
                {item.kind === 'linear' ? <Columns3 size={16} aria-hidden="true" /> : <LayoutGrid size={16} aria-hidden="true" />}
                <span>
                  <strong>
                    {item.quantity} × {size(item)}
                  </strong>
                  <small>{item.material || 'Material sem nome'}</small>
                </span>
              </span>
              <IconButton icon={<Trash2 size={16} />} label={`Apagar sobra de ${size(item)}`} variant="danger" onClick={() => remove(item.id)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
