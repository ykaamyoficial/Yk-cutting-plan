import { useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import type { CuttingPlanResult as CuttingPlanResultData } from '../../domain/cutting/types'
import { formatMm } from '../../shared/formatters/formatMm'
import { formatPercentage } from '../../shared/formatters/formatArea'
import { buildPieceColorMap } from '../../shared/pieceColors'
import { CuttingBarCard } from './CuttingBarCard'
import { PlanResultSummary } from './PlanResultSummary'

interface CuttingPlanResultProps {
  materialName: string
  result: CuttingPlanResultData
}

const INITIAL_VISIBLE_BARS = 20
const MAX_TOTAL_ANIMATION_DELAY_SECONDS = 0.5

export function CuttingPlanResult({ materialName, result }: CuttingPlanResultProps) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_BARS)
  const colorMap = useMemo(() => buildPieceColorMap(result.bars), [result.bars])
  const visibleBars = result.bars.slice(0, visibleCount)
  const remainingCount = result.bars.length - visibleBars.length
  const barLength = (bar: (typeof result.bars)[number]) => bar.stockLengthMm ?? result.stockLengthMm
  const totalStockMm = result.bars.reduce((sum, bar) => sum + barLength(bar), 0)
  const lengths = new Set(result.bars.map(barLength))
  const scaleMm = Math.max(...result.bars.map(barLength))
  const newByLength = new Map<number, number>()
  for (const bar of result.bars) if (bar.stockKind !== 'leftover') newByLength.set(barLength(bar), (newByLength.get(barLength(bar)) ?? 0) + 1)
  const newBarsText =
    newByLength.size > 1 ? [...newByLength].sort((a, b) => b[0] - a[0]).map(([length, count]) => `${count} × ${formatMm(length)}`).join(' + ') : undefined
  const totalPiecesMm = result.bars.reduce((sum, bar) => sum + bar.piecesLengthMm, 0)
  const totalLeftoverMm = result.bars.reduce((sum, bar) => sum + bar.leftoverMm, 0)
  const utilizationPercentage = totalStockMm > 0 ? (totalPiecesMm / totalStockMm) * 100 : 0
  const delayStep = result.bars.length > 0 ? Math.min(0.04, MAX_TOTAL_ANIMATION_DELAY_SECONDS / result.bars.length) : 0

  return (
    <div className="plan-result">
      <p className="plan-result__title">{materialName || 'Material sem nome'}</p>

      <PlanResultSummary
        requiredStockCount={result.requiredStockCount}
        stockLengthMm={result.stockLengthMm}
        totalRequestedPieces={result.totalRequestedPieces}
        usedLeftoverCount={result.usedLeftoverCount}
        newBarsText={newBarsText}
      />

      <p className="plan-result__efficiency">
        Aproveitamento do material: <strong>{formatPercentage(utilizationPercentage)}</strong> · Sobra total:{' '}
        <strong>{formatMm(totalLeftoverMm)}</strong>
      </p>

      {newBarsText && (result.usedLeftoverCount ?? 0) > 0 && <p className="plan-result__efficiency">Barras novas: {newBarsText}</p>}

      {result.optimizationStatus === 'best_found' ? (
        <p className="plan-result__note">Foi gerado o melhor plano encontrado dentro do tempo de cálculo.</p>
      ) : (
        <p className="plan-result__note">Este é o menor número de barras possível para estas peças.</p>
      )}

      <div className="plan-result__bars">
        {visibleBars.map((bar, index) => (
          <CuttingBarCard
            key={bar.barNumber}
            bar={bar}
            stockLengthMm={result.stockLengthMm}
            scaleMm={scaleMm}
            showLength={lengths.size > 1}
            colorMap={colorMap}
            animationDelaySeconds={index * delayStep}
          />
        ))}
      </div>

      {remainingCount > 0 && (
        <Button variant="secondary" onClick={() => setVisibleCount((count) => count + INITIAL_VISIBLE_BARS)}>
          Mostrar mais barras ({remainingCount} restantes)
        </Button>
      )}
    </div>
  )
}
