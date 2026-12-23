import { computeBarMetrics } from './calculations'
import type { OptimizeLinearCutInput, OptimizeLinearCutOutput } from './types'

export interface ResultValidation {
  isValid: boolean
  errors: string[]
}

/**
 * Independently re-checks an optimizer result against the original request.
 * A result must pass this validation before it is shown to the user
 * (spec section 16).
 */
export function validateOptimizationResult(
  input: OptimizeLinearCutInput,
  output: OptimizeLinearCutOutput,
): ResultValidation {
  const errors: string[] = []
  const { stockLengthMm, kerfMm } = input

  const requestedCounts = new Map<number, number>()
  let totalRequestedQuantity = 0
  for (const item of input.items) {
    if (!Number.isInteger(item.lengthMm) || item.lengthMm <= 0) continue
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) continue
    requestedCounts.set(item.lengthMm, (requestedCounts.get(item.lengthMm) ?? 0) + item.quantity)
    totalRequestedQuantity += item.quantity
  }

  // Every bar must be the main length, another new length of the plan, or one of its leftovers (within the count).
  const allowedLengths = new Set<number>([stockLengthMm])
  const leftoverLimit = new Map<string, number>()
  for (const stock of input.extraStocks ?? []) {
    allowedLengths.add(stock.lengthMm)
    if (stock.kind === 'leftover') leftoverLimit.set(stock.id, (leftoverLimit.get(stock.id) ?? 0) + (stock.quantity ?? 0))
  }
  const leftoverUse = new Map<string, number>()

  const producedCounts = new Map<number, number>()
  let totalProducedPieces = 0

  for (const bar of output.bars) {
    const lengths = bar.pieces.map((piece) => piece.lengthMm)
    const barLength = bar.stockLengthMm ?? stockLengthMm
    const metrics = computeBarMetrics(lengths, barLength, kerfMm)

    if (!allowedLengths.has(barLength)) {
      errors.push(`A barra ${bar.barNumber} tem um comprimento que não está no plano.`)
    }
    if (bar.stockKind === 'leftover') {
      const key = bar.stockId ?? ''
      leftoverUse.set(key, (leftoverUse.get(key) ?? 0) + 1)
    }

    if (metrics.consumedLengthMm > barLength) {
      errors.push(`A barra ${bar.barNumber} ultrapassa o comprimento disponível da barra inteira.`)
    }
    if (metrics.piecesLengthMm !== bar.piecesLengthMm) {
      errors.push(`Divergência no comprimento total das peças da barra ${bar.barNumber}.`)
    }
    if (metrics.cutCount !== bar.cutCount) {
      errors.push(`Divergência na quantidade de cortes da barra ${bar.barNumber}.`)
    }
    if (metrics.kerfLossMm !== bar.kerfLossMm) {
      errors.push(`Divergência na perda de corte da barra ${bar.barNumber}.`)
    }
    if (metrics.leftoverMm !== bar.leftoverMm) {
      errors.push(`Divergência na sobra da barra ${bar.barNumber}.`)
    }
    if (metrics.leftoverMm < 0) {
      errors.push(`A barra ${bar.barNumber} possui sobra negativa.`)
    }

    for (const length of lengths) {
      producedCounts.set(length, (producedCounts.get(length) ?? 0) + 1)
    }
    totalProducedPieces += lengths.length
  }

  for (const [length, quantity] of requestedCounts.entries()) {
    const produced = producedCounts.get(length) ?? 0
    if (produced !== quantity) {
      errors.push(`A medida de ${length} mm não foi totalmente atendida (${produced}/${quantity}).`)
    }
  }

  for (const [length] of producedCounts.entries()) {
    if (!requestedCounts.has(length)) {
      errors.push(`Foi produzida uma peça de ${length} mm que não foi solicitada.`)
    }
  }

  if (totalProducedPieces !== totalRequestedQuantity) {
    errors.push('A quantidade total de peças produzidas não corresponde ao total solicitado.')
  }

  for (const [id, used] of leftoverUse) {
    if (used > (leftoverLimit.get(id) ?? 0)) errors.push('O plano usa mais sobras do que as informadas.')
  }

  const leftoverBars = output.bars.filter((bar) => bar.stockKind === 'leftover').length
  if (output.requiredStockCount !== output.bars.length - leftoverBars) {
    errors.push('A quantidade de barras informada não corresponde ao número de barras do resultado.')
  }
  if ((output.usedLeftoverCount ?? 0) !== leftoverBars) {
    errors.push('A quantidade de sobras informada não corresponde ao resultado.')
  }

  return { isValid: errors.length === 0, errors }
}
