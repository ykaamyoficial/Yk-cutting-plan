import { motion } from 'motion/react'
import type { CuttingBarResult } from '../../domain/cutting/types'
import { EASE_EMPHASIZED } from '../../shared/motion'

interface CuttingBarViewProps {
  bar: CuttingBarResult
  stockLengthMm: number
  /** The longest bar of the plan: shorter bars and leftovers are drawn shorter, to scale. */
  scaleMm?: number
  colorMap: Map<number, string>
  delaySeconds?: number
}

export function CuttingBarView({ bar, stockLengthMm, scaleMm, colorMap, delaySeconds = 0 }: CuttingBarViewProps) {
  const widthShare = scaleMm && scaleMm > stockLengthMm ? (stockLengthMm / scaleMm) * 100 : 100
  return (
    <motion.div
      className={`bar-view${bar.stockKind === 'leftover' ? ' bar-view--leftover-stock' : ''}`}
      role="img"
      aria-label={`Representação da barra ${bar.barNumber}`}
      style={{ transformOrigin: 'left', width: `${widthShare}%` }}
      initial={{ scaleX: 0.02, opacity: 0.5 }}
      animate={{ scaleX: 1, opacity: 1 }}
      transition={{ duration: 0.6, delay: delaySeconds, ease: EASE_EMPHASIZED }}
    >
      {bar.pieces.map((piece, index) => {
        const widthPercent = (piece.lengthMm / stockLengthMm) * 100
        const shownPercent = (widthPercent * widthShare) / 100
        return (
          <div
            key={index}
            className="bar-view__segment"
            style={{ width: `${widthPercent}%`, backgroundColor: colorMap.get(piece.lengthMm) }}
            title={piece.name ? `${piece.name}: ${piece.lengthMm} mm` : `${piece.lengthMm} mm`}
          >
            {shownPercent > 6 ? piece.lengthMm : ''}
          </div>
        )
      })}
      {bar.leftoverMm > 0 && (
        <div
          className="bar-view__segment bar-view__segment--leftover"
          style={{ width: `${(bar.leftoverMm / stockLengthMm) * 100}%` }}
          title={`Sobra: ${bar.leftoverMm} mm`}
        >
          {(bar.leftoverMm / stockLengthMm) * widthShare > 8 ? 'SOBRA' : ''}
        </div>
      )}
    </motion.div>
  )
}
