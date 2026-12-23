import { Check, Crown, Recycle } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/ui/Button'
import { usePremium } from '../premium/premiumState'
import { useSettings } from '../settings/settings'
import { formatMm } from '../shared/formatters/formatMm'
import { useLeftovers, type LeftoverKind, type NewLeftover } from './leftovers'

export interface OffcutLine {
  widthMm: number | null
  lengthMm: number
  quantity: number
}

interface LeftoverActionsProps {
  kind: LeftoverKind
  material: string
  /** Saved leftovers the plan uses: saved id → how many. */
  usedFromList: ReadonlyMap<string, number>
  /** Pieces this plan leaves that are worth keeping (already above the minimum size). */
  offcuts: OffcutLine[]
  applied: boolean
  onApplied: () => void
}

function describe(line: OffcutLine): string {
  const size = line.widthMm !== null ? `${line.widthMm.toLocaleString('pt-BR')} × ${formatMm(line.lengthMm)}` : formatMm(line.lengthMm)
  return line.quantity > 1 ? `${line.quantity} de ${size}` : size
}

/**
 * After the cut: one tap takes the used leftovers off the list and keeps the new
 * ones worth saving. Nothing changes until the person taps; it is never required.
 */
export function LeftoverActions({ kind, material, usedFromList, offcuts, applied, onApplied }: LeftoverActionsProps) {
  const { add, take, access } = useLeftovers()
  const { settings } = useSettings()
  const premium = usePremium()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const usedCount = [...usedFromList.values()].reduce((sum, n) => sum + n, 0)
  const keepCount = offcuts.reduce((sum, line) => sum + line.quantity, 0)
  if (usedCount === 0 && keepCount === 0) return null

  const apply = async () => {
    if (access === 'locked') {
      premium.openPremium()
      return
    }
    setSaving(true)
    setError(null)
    const results = []
    if (usedCount > 0) results.push(await take(usedFromList))
    if (keepCount > 0) {
      const pieces: NewLeftover[] = offcuts.map((line) => ({ kind, material, lengthMm: line.lengthMm, widthMm: line.widthMm, quantity: line.quantity }))
      results.push(await add(pieces))
    }
    setSaving(false)
    const failed = results.find((result) => result.error)
    if (failed) setError(failed.error)
    else onApplied()
  }

  return (
    <div className="leftover-actions">
      <div className="leftover-actions__text">
        <strong>
          <Recycle size={16} aria-hidden="true" /> Sobras deste plano
          {access === 'preview' && <span className="badge-premium">Prévia do Premium</span>}
          {access === 'locked' && (
            <span className="badge-premium">
              <Crown size={12} aria-hidden="true" /> Premium
            </span>
          )}
        </strong>
        {keepCount > 0 && (
          <span>
            Deixa {keepCount} {keepCount === 1 ? 'sobra' : 'sobras'} de {formatMm(settings.minLeftoverMm)} ou mais: {offcuts.slice(0, 4).map(describe).join(', ')}
            {offcuts.length > 4 ? '…' : ''}.
          </span>
        )}
        {usedCount > 0 && (
          <span>
            Usa {usedCount} {usedCount === 1 ? 'sobra guardada' : 'sobras guardadas'}.
          </span>
        )}
      </div>
      {access === 'locked' && <span className="leftover-actions__premium">Guardar e dar baixa na lista de sobras é do Premium.</span>}
      {error && <p className="field-error">{error}</p>}
      {applied ? (
        <p className="leftover-actions__done" role="status">
          <Check size={16} aria-hidden="true" /> Lista de sobras atualizada.
        </p>
      ) : (
        <Button variant="secondary" icon={<Check size={16} />} onClick={() => void apply()} loading={saving} loadingLabel="Atualizando...">
          Cortei: atualizar sobras
        </Button>
      )}
    </div>
  )
}
