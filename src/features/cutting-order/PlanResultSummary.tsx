import { motion } from 'motion/react'
import { formatMm } from '../../shared/formatters/formatMm'
import { DURATION_SLOW, EASE_EMPHASIZED } from '../../shared/motion'

interface PlanResultSummaryProps {
  requiredStockCount: number
  stockLengthMm: number
  totalRequestedPieces: number
  /** Leftovers the plan uses (absent or 0: none). */
  usedLeftoverCount?: number
  /** New bars by length, when the plan mixes lengths (e.g. "2 × 6.000 mm + 1 × 3.000 mm"). */
  newBarsText?: string
}

export function PlanResultSummary({ requiredStockCount, stockLengthMm, totalRequestedPieces, usedLeftoverCount = 0, newBarsText }: PlanResultSummaryProps) {
  return (
    <motion.div
      className="result-summary"
      initial={{ opacity: 0, y: 12, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: DURATION_SLOW, ease: EASE_EMPHASIZED }}
    >
      <div className="result-summary__stat result-summary__stat--primary">
        <span className="result-number">{requiredStockCount}</span>
        <span className="result-summary__label">{usedLeftoverCount > 0 || newBarsText ? 'Barras novas necessárias' : 'Barras inteiras necessárias'}</span>
      </div>
      {usedLeftoverCount > 0 ? (
        <div className="result-summary__stat">
          <span className="result-summary__value">{usedLeftoverCount}</span>
          <span className="result-summary__label">{usedLeftoverCount === 1 ? 'Sobra usada' : 'Sobras usadas'}</span>
        </div>
      ) : (
        <div className="result-summary__stat">
          <span className="result-summary__value">{newBarsText ?? formatMm(stockLengthMm)}</span>
          <span className="result-summary__label">{newBarsText ? 'Barras novas' : 'Comprimento de cada barra'}</span>
        </div>
      )}
      <div className="result-summary__stat">
        <span className="result-summary__value">{totalRequestedPieces}</span>
        <span className="result-summary__label">Total de peças</span>
      </div>
    </motion.div>
  )
}
