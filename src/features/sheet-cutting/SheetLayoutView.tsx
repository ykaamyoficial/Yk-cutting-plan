import { motion } from 'motion/react'
import { useId } from 'react'
import type { SheetPiecePlacement } from '../../domain/sheet-cutting/types'

interface SheetLayoutViewProps {
  sheetWidthMm: number
  sheetHeightMm: number
  placements: SheetPiecePlacement[]
  colorMap: Map<string, string>
  ariaLabel: string
  /** Strip kept free along every edge, in mm: drawn as a solid band with a dashed line where it ends. */
  edgeMarginMm?: number
  delaySeconds?: number
  animate?: boolean
}

const MAX_LABELED_PIECES = 80
/** Average glyph width of the label font, as a share of the font size. */
const GLYPH_WIDTH = 0.62

/**
 * Drawing of one sheet, to scale, pieces starting at the top-left corner. Everything
 * that is not a piece is leftover and is hatched, so leftover beside the pieces shows
 * as clearly as leftover below them. Piece outlines keep a fixed on-screen width, so the
 * cut lines between pieces stay visible on a phone even when the kerf is a few
 * millimetres. Labels shrink to fit their piece and have a dark halo, so they read on
 * every piece color.
 */
export function SheetLayoutView({
  sheetWidthMm,
  sheetHeightMm,
  placements,
  colorMap,
  ariaLabel,
  edgeMarginMm = 0,
  delaySeconds = 0,
  animate = true,
}: SheetLayoutViewProps) {
  const hatchId = `sobra-${useId().replace(/:/g, '')}`
  const canShowLabels = placements.length <= MAX_LABELED_PIECES
  const hatchStepMm = Math.max(sheetWidthMm, sheetHeightMm) / 60

  return (
    <motion.svg
      viewBox={`0 0 ${sheetWidthMm} ${sheetHeightMm}`}
      preserveAspectRatio="xMidYMid meet"
      className="sheet-layout-view"
      style={{ aspectRatio: `${sheetWidthMm} / ${sheetHeightMm}` }}
      role="img"
      aria-label={ariaLabel}
      initial={animate ? { opacity: 0 } : undefined}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, delay: delaySeconds }}
    >
      <defs>
        <pattern id={hatchId} width={hatchStepMm} height={hatchStepMm} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={hatchStepMm} className="sheet-layout-view__hatch" />
        </pattern>
      </defs>

      <rect x={0} y={0} width={sheetWidthMm} height={sheetHeightMm} className="sheet-layout-view__sheet" />
      <rect
        x={0}
        y={0}
        width={sheetWidthMm}
        height={sheetHeightMm}
        fill={`url(#${hatchId})`}
        className="sheet-layout-view__leftover"
        data-testid="sheet-leftover"
      />

      {edgeMarginMm > 0 && (
        <g data-testid="sheet-edge-margin">
          <path
            d={`M0 0H${sheetWidthMm}V${sheetHeightMm}H0Z M${edgeMarginMm} ${edgeMarginMm}V${sheetHeightMm - edgeMarginMm}H${sheetWidthMm - edgeMarginMm}V${edgeMarginMm}Z`}
            fillRule="evenodd"
            className="sheet-layout-view__margin"
          />
          <rect
            x={edgeMarginMm}
            y={edgeMarginMm}
            width={sheetWidthMm - 2 * edgeMarginMm}
            height={sheetHeightMm - 2 * edgeMarginMm}
            className="sheet-layout-view__margin-line"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      )}

      {placements.map((placement) => {
        // Always width × height as drawn on the sheet, so a rotated piece reads the way it is cut.
        const label = `${placement.widthMm} × ${placement.heightMm}${placement.rotated ? ' ↻' : ''}`
        const byWidth = (placement.widthMm * 0.86) / (label.length * GLYPH_WIDTH)
        const byHeight = placement.heightMm * 0.42
        const fontSizeMm = Math.min(byWidth, byHeight, Math.max(sheetWidthMm, sheetHeightMm) / 22)
        const labelFits = fontSizeMm >= Math.max(sheetWidthMm, sheetHeightMm) / 75

        return (
          <g key={placement.instanceId}>
            <rect
              x={placement.xMm}
              y={placement.yMm}
              width={placement.widthMm}
              height={placement.heightMm}
              className="sheet-layout-view__piece"
              style={{ fill: colorMap.get(placement.itemId) }}
              vectorEffect="non-scaling-stroke"
              opacity={animate ? undefined : 1}
            >
              <title>
                {placement.widthMm} × {placement.heightMm} mm na chapa
                {placement.rotated ? ` (peça de ${placement.originalWidthMm} × ${placement.originalHeightMm} mm, girada)` : ''}
              </title>
            </rect>
            {canShowLabels && labelFits && (
              <>
                {/* Dark halo drawn first, then the white text, so it reads on every piece color. */}
                <text
                  x={placement.xMm + placement.widthMm / 2}
                  y={placement.yMm + placement.heightMm / 2}
                  fontSize={fontSizeMm}
                  className="sheet-layout-view__label-halo"
                  textAnchor="middle"
                  dominantBaseline="central"
                  strokeWidth={fontSizeMm * 0.14}
                  aria-hidden="true"
                >
                  {label}
                </text>
                <text
                  x={placement.xMm + placement.widthMm / 2}
                  y={placement.yMm + placement.heightMm / 2}
                  fontSize={fontSizeMm}
                  className="sheet-layout-view__label"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {label}
                </text>
              </>
            )}
          </g>
        )
      })}

      <rect
        x={0}
        y={0}
        width={sheetWidthMm}
        height={sheetHeightMm}
        className="sheet-layout-view__edge"
        vectorEffect="non-scaling-stroke"
      />
    </motion.svg>
  )
}
