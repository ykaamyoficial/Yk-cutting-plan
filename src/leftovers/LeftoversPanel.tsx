import { CloudUpload, Columns3, Crown, LayoutGrid, Recycle, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/ui/Button'
import { IconButton } from '../components/ui/IconButton'
import { usePremium } from '../premium/premiumState'
import { formatMm } from '../shared/formatters/formatMm'
import { useLeftovers, type StoredLeftover } from './leftovers'

function size(item: StoredLeftover): string {
  return item.widthMm !== null ? `${item.widthMm.toLocaleString('pt-BR')} × ${formatMm(item.lengthMm)}` : formatMm(item.lengthMm)
}

function sortList(list: readonly StoredLeftover[]): StoredLeftover[] {
  return [...list].sort((a, b) => a.kind.localeCompare(b.kind) || a.material.localeCompare(b.material, 'pt-BR') || b.lengthMm - a.lengthMm)
}

function LeftoverRows({ list, onRemove }: { list: readonly StoredLeftover[]; onRemove?: (id: string) => void }) {
  return (
    <ul className="row-list">
      {sortList(list).map((item) => (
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
          {onRemove && <IconButton icon={<Trash2 size={16} />} label={`Apagar sobra de ${size(item)}`} variant="danger" onClick={() => onRemove(item.id)} />}
        </li>
      ))}
    </ul>
  )
}

/** The saved leftovers. Premium keeps them in the account; the preview keeps them here to try. */
export function LeftoversPanel() {
  const { access, leftovers, loading, error, deviceWaiting, remove, moveDeviceToCloud } = useLeftovers()
  const premium = usePremium()
  const [moving, setMoving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const waiting = deviceWaiting.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <section className="card panel">
      <div className="panel__header">
        <h2 className="panel__title">
          <Recycle size={18} aria-hidden="true" /> Sobras guardadas
        </h2>
        <span className="badge-premium">
          <Crown size={12} aria-hidden="true" /> {access === 'preview' ? 'Prévia do Premium' : 'Premium'}
        </span>
      </div>

      {access === 'locked' ? (
        <>
          <p className="panel__hint">
            Com o Premium, cada plano cortado atualiza esta lista: tira as sobras usadas e guarda as novas. Os próximos planos usam essas sobras antes
            de material novo. Digitar sobras dentro de um plano continua grátis.
          </p>
          {waiting > 0 && (
            <>
              <p className="panel__hint">
                Há {waiting} {waiting === 1 ? 'sobra guardada' : 'sobras guardadas'} neste aparelho, esperando o Premium. Nada foi apagado.
              </p>
              <LeftoverRows list={deviceWaiting} />
            </>
          )}
          <div className="panel__actions">
            <Button variant="secondary" icon={<Crown size={16} />} onClick={premium.openPremium}>
              Conhecer o Premium
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="panel__hint">
            {access === 'preview'
              ? 'Nesta prévia a lista fica neste navegador para você testar. No site publicado ela é do Premium e fica na sua conta.'
              : 'Depois de cortar um plano, toque em "Cortei: atualizar sobras". Os planos usam estas sobras antes de material novo.'}
          </p>
          {access === 'cloud' && waiting > 0 && (
            <div className="panel__actions">
              <p className="panel__hint">
                Há {waiting} {waiting === 1 ? 'sobra guardada' : 'sobras guardadas'} só neste aparelho.
              </p>
              <Button
                variant="secondary"
                icon={<CloudUpload size={16} />}
                loading={moving}
                loadingLabel="Enviando..."
                onClick={async () => {
                  setMoving(true)
                  const result = await moveDeviceToCloud()
                  setMoving(false)
                  setMessage(result.error)
                }}
              >
                Levar para a nuvem
              </Button>
            </div>
          )}
          {(error || message) && <p className="field-error">{error ?? message}</p>}
          {loading ? (
            <p className="panel__empty">Carregando...</p>
          ) : leftovers.length === 0 ? (
            <p className="panel__empty">Nenhuma sobra guardada ainda.</p>
          ) : (
            <LeftoverRows list={leftovers} onRemove={(id) => void remove(id)} />
          )}
        </>
      )}
    </section>
  )
}
