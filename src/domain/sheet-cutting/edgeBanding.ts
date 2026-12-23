/**
 * Edge tape (fita de borda) per side of a piece. A piece is typed as width × length:
 * the two "C" sides run along the length, the two "L" sides along the width.
 */
export interface PieceEdges {
  /** First side along the length. */
  c1: boolean
  c2: boolean
  /** First side along the width. */
  l1: boolean
  l2: boolean
}

export const NO_EDGES: PieceEdges = { c1: false, c2: false, l1: false, l2: false }

export function hasEdges(edges: PieceEdges | undefined): edges is PieceEdges {
  return !!edges && (edges.c1 || edges.c2 || edges.l1 || edges.l2)
}

export function isPieceEdges(value: unknown): value is PieceEdges {
  const e = value as Partial<PieceEdges> | null
  return typeof e === 'object' && e !== null && ['c1', 'c2', 'l1', 'l2'].every((key) => typeof e[key as keyof PieceEdges] === 'boolean')
}

/** Short code for a piece's tape, like "2C 1L" (sides along the length, then along the width). */
export function edgesCode(edges: PieceEdges | undefined): string {
  if (!hasEdges(edges)) return ''
  const c = Number(edges.c1) + Number(edges.c2)
  const l = Number(edges.l1) + Number(edges.l2)
  return [c > 0 ? `${c}C` : '', l > 0 ? `${l}L` : ''].filter(Boolean).join(' ')
}

/**
 * Size to cut so the piece ends at its typed size once the tape is glued: each
 * taped "C" side takes the tape off the width, each taped "L" side off the length.
 * Rounded to the millimetre, since the saw and the plan work in whole millimetres.
 */
export function cutSize(widthMm: number, lengthMm: number, edges: PieceEdges | undefined, tapeMm: number, discount: boolean): { widthMm: number; lengthMm: number } {
  if (!discount || !hasEdges(edges) || !(tapeMm > 0)) return { widthMm, lengthMm }
  return {
    widthMm: Math.round(widthMm - tapeMm * (Number(edges.c1) + Number(edges.c2))),
    lengthMm: Math.round(lengthMm - tapeMm * (Number(edges.l1) + Number(edges.l2))),
  }
}

/** Tape for one piece, in mm: each taped "C" side is as long as the piece, each "L" side as wide. */
export function tapeLengthMm(widthMm: number, lengthMm: number, edges: PieceEdges | undefined): number {
  if (!hasEdges(edges)) return 0
  return lengthMm * (Number(edges.c1) + Number(edges.c2)) + widthMm * (Number(edges.l1) + Number(edges.l2))
}

/** How many sides of one piece get tape. */
export function tapedSides(edges: PieceEdges | undefined): number {
  return hasEdges(edges) ? Number(edges.c1) + Number(edges.c2) + Number(edges.l1) + Number(edges.l2) : 0
}
