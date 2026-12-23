import { Check, Recycle } from 'lucide-react'
import { Button } from '../components/ui/Button'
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
  const size = line.widthMm !== null ? `${line.widthMm} × ${formatMm(line.lengthMm)}` : formatMm(line.lengthMm)
  return `${line.quantity} × ${size}`
}

/**
 * After the cut: one tap takes the used leftovers off the list and keeps the new
 * ones worth saving. Nothing changes until the person taps; it is never required.
 */
export function LeftoverActions({ kind, material, usedFromList, offcuts, applied, onApplied }: LeftoverActionsProps) {
  const { add, take } = useLeftovers()
  const { settings } = useSettings()
  const usedCount = [...usedFromList.values()].reduce((sum, n) => sum + n, 0)
  const keepCount = offcuts.reduce((sum, line) => sum + line.quantity, 0)
  if (usedCount === 0 && keepCount === 0) return null

  const apply = () => {
    if (usedCount > 0) take(usedFromList)
    if (keepCount > 0) {
      const pieces: NewLeftover[] = offcuts.map((line) => ({ kind, material, lengthMm: line.lengthMm, widthMm: line.widthMm, quantity: line.quantity }))
      add(pieces)
    }
    onApplied()
  }

  return (
    <div className="leftover-actions">
      <div className="leftover-actions__text">
        <strong>
          <Recycle size={16} aria-hidden="true" /> Sobras deste plano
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
      {applied ? (
        <p className="leftover-actions__done" role="status">
          <Check size={16} aria-hidden="true" /> Lista de sobras atualizada.
        </p>
      ) : (
        <Button variant="secondary" icon={<Check size={16} />} onClick={apply}>
          Cortei: atualizar sobras
        </Button>
      )}
    </div>
  )
}
