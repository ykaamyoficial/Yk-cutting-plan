import { edgesCode, NO_EDGES, type PieceEdges } from '../../domain/sheet-cutting/edgeBanding'

interface PieceEdgesEditorProps {
  edges: PieceEdges | undefined
  grain: boolean
  widthMm: number | null
  lengthMm: number | null
  onChange: (partial: { edges?: PieceEdges; grain?: boolean }) => void
}

/**
 * The piece as a rectangle: tap a side to put tape on it (C = along the length,
 * L = along the width). "Veio" keeps the piece from turning, so the grain runs
 * along the length.
 */
export function PieceEdgesEditor({ edges, grain, widthMm, lengthMm, onChange }: PieceEdgesEditorProps) {
  const current = edges ?? NO_EDGES
  const toggle = (side: keyof PieceEdges) => onChange({ edges: { ...current, [side]: !current[side] } })
  const all = current.c1 && current.c2 && current.l1 && current.l2
  const side = (key: keyof PieceEdges, label: string, where: string) => (
    <button
      type="button"
      className={`edges-editor__side edges-editor__side--${where}${current[key] ? ' edges-editor__side--on' : ''}`}
      aria-pressed={current[key]}
      onClick={() => toggle(key)}
    >
      {label}
    </button>
  )
  return (
    <div className="edges-editor">
      <div className="edges-editor__piece">
        {side('l1', 'L1', 'top')}
        {side('c1', 'C1', 'left')}
        <div className={`edges-editor__body${grain ? ' edges-editor__body--grain' : ''}`} aria-hidden="true">
          <span>{widthMm ?? 'larg.'}</span>
          <span className="edges-editor__by">×</span>
          <span>{lengthMm ?? 'compr.'}</span>
        </div>
        {side('c2', 'C2', 'right')}
        {side('l2', 'L2', 'bottom')}
      </div>
      <div className="edges-editor__side-panel">
        <p className="edges-editor__hint">Toque nos lados que levam fita. C fica no comprimento, L na largura.</p>
        <p className="edges-editor__code">{edgesCode(current) || 'Sem fita'}</p>
        <button
          type="button"
          className="edges-editor__all"
          onClick={() => onChange({ edges: all ? NO_EDGES : { c1: true, c2: true, l1: true, l2: true } })}
        >
          {all ? 'Tirar a fita' : 'Fita nos 4 lados'}
        </button>
        <label className="edges-editor__grain">
          <input type="checkbox" checked={grain} onChange={(event) => onChange({ grain: event.target.checked })} />
          Veio no comprimento (a peça não gira)
        </label>
      </div>
    </div>
  )
}
