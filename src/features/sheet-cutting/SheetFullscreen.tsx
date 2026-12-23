import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { PieceEdges } from '../../domain/sheet-cutting/edgeBanding'
import { formatAreaM2, formatPercentage } from '../../shared/formatters/formatArea'
import type { LayoutGroup } from './SheetCuttingResult'
import { SheetLayoutView } from './SheetLayoutView'

interface SheetFullscreenProps {
  groups: LayoutGroup[]
  index: number
  onIndexChange: (index: number) => void
  onClose: () => void
  sheetWidthMm: number
  sheetHeightMm: number
  colorMap: Map<string, string>
  names?: ReadonlyMap<string, string>
  edges?: ReadonlyMap<string, PieceEdges>
  edgeMarginMm: number
  sheetLabel: (group: LayoutGroup) => string
}

/**
 * One sheet over the whole screen, for reading at the saw: big drawing, the sheet's
 * usage and leftover on top, and large previous/next buttons. Arrow keys and a swipe
 * move between sheets; Esc closes.
 */
export function SheetFullscreen({
  groups,
  index,
  onIndexChange,
  onClose,
  sheetWidthMm,
  sheetHeightMm,
  colorMap,
  names,
  edges,
  edgeMarginMm,
  sheetLabel,
}: SheetFullscreenProps) {
  const group = groups[index] as LayoutGroup
  const closeRef = useRef<HTMLButtonElement>(null)
  const touchStart = useRef<number | null>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowRight' && index < groups.length - 1) onIndexChange(index + 1)
      if (event.key === 'ArrowLeft' && index > 0) onIndexChange(index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, groups.length, onClose, onIndexChange])

  const w = group.layout.stockWidthMm ?? sheetWidthMm
  const h = group.layout.stockHeightMm ?? sheetHeightMm
  const leftoverM2 = Math.max(0, (w * h - group.layout.usedAreaMm2) / 1_000_000)

  return createPortal(
    <div className="sheet-full" role="dialog" aria-modal="true" aria-label={`${sheetLabel(group)} em tela cheia`}>
      <header className="sheet-full__bar">
        <div className="sheet-full__title">
          <strong>{sheetLabel(group)}</strong>
          <span>
            {formatPercentage(group.layout.utilizationPercentage)} aproveitado · sobra {formatAreaM2(leftoverM2)} ·{' '}
            {group.layout.placements.length} peças
          </span>
        </div>
        <button ref={closeRef} type="button" className="sheet-full__close" onClick={onClose} aria-label="Fechar tela cheia">
          <X size={26} />
        </button>
      </header>
      <div
        className="sheet-full__body"
        onTouchStart={(event) => (touchStart.current = event.touches[0]?.clientX ?? null)}
        onTouchEnd={(event) => {
          const start = touchStart.current
          const end = event.changedTouches[0]?.clientX
          touchStart.current = null
          if (start === null || end === undefined || Math.abs(end - start) < 60) return
          if (end < start && index < groups.length - 1) onIndexChange(index + 1)
          if (end > start && index > 0) onIndexChange(index - 1)
        }}
      >
        <SheetLayoutView
          key={group.startSheet}
          sheetWidthMm={w}
          sheetHeightMm={h}
          placements={group.layout.placements}
          colorMap={colorMap}
          ariaLabel={`Desenho da ${sheetLabel(group).toLowerCase()}`}
          edgeMarginMm={edgeMarginMm}
          animate={false}
          names={names}
          edges={edges}
        />
      </div>
      <footer className="sheet-full__nav">
        <button type="button" onClick={() => onIndexChange(index - 1)} disabled={index === 0}>
          <ChevronLeft size={26} /> Anterior
        </button>
        <span>
          {index + 1} de {groups.length}
        </span>
        <button type="button" onClick={() => onIndexChange(index + 1)} disabled={index >= groups.length - 1}>
          Próxima <ChevronRight size={26} />
        </button>
      </footer>
    </div>,
    document.body,
  )
}
