import { motion } from 'motion/react'
import { useId } from 'react'
import type { SheetPiecePlacement } from '../../domain/sheet-cutting/types'
import { planLabels, type LabelPlan } from './sheetLabels'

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


/**
 * Drawing of one sheet, to scale, pieces starting at the top-left corner. Everything
 * that is not a piece is leftover and is hatched, so leftover beside the pieces shows
 * as clearly as leftover below them. Piece outlines keep a fixed on-screen width, so the
 * cut lines between pieces stay visible on a phone even when the kerf is a few
 * millimetres. Labels shrink to fit their piece and have a dark halo, so they read on
 * every piece color. A piece too narrow for its measure gets it written vertically, and
 * a piece too small even for that gets a number, listed with its measure under the
 * drawing, so no piece is left unnamed.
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
  const hatchStepMm = Math.max(sheetWidthMm, sheetHeightMm) / 60
  const { labels, numbered } = planLabels(placements, sheetWidthMm, sheetHeightMm)

  return (
    <>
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

        {placements.map((placement, index) => {
          const label = labels[index] as LabelPlan
          const cx = placement.xMm + placement.widthMm / 2
          const cy = placement.yMm + placement.heightMm / 2
          const transform = label.mode === 'vertical' ? `rotate(-90 ${cx} ${cy})` : undefined
          const textProps = {
            x: cx,
            y: cy,
            fontSize: label.fontSizeMm,
            textAnchor: 'middle' as const,
            dominantBaseline: 'central' as const,
            transform,
          }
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
              {/* Dark halo drawn first, then the white text, so it reads on every piece color. */}
              <text {...textProps} className="sheet-layout-view__label-halo" strokeWidth={label.fontSizeMm * 0.14} aria-hidden="true">
                {label.text}
              </text>
              <text {...textProps} className="sheet-layout-view__label" data-mode={label.mode}>
                {label.text}
              </text>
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
      {numbered.length > 0 && (
        <ul className="sheet-layout-numbers" aria-label="Peças numeradas no desenho">
          {numbered.map((entry) => (
            <li key={entry.number}>
              <span className="sheet-layout-numbers__swatch" style={{ backgroundColor: colorMap.get(entry.itemId) }}>
                {entry.number}
              </span>
              {entry.measure} mm
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
