import { formatMm } from './formatMm'

interface SequencePiece {
  lengthMm: number
  name?: string
}

/** "3 peças de 1.200 mm (travessa) + 1 peça de 750 mm": equal pieces in a row are counted together. */
export function groupedSequenceLabel(pieces: readonly SequencePiece[]): string {
  const groups: Array<{ lengthMm: number; name: string; count: number }> = []
  for (const piece of pieces) {
    const name = piece.name ?? ''
    const last = groups[groups.length - 1]
    if (last && last.lengthMm === piece.lengthMm && last.name === name) {
      last.count += 1
    } else {
      groups.push({ lengthMm: piece.lengthMm, name, count: 1 })
    }
  }
  return groups
    .map((group) => {
      const base = group.count > 1 ? `${group.count} peças de ${formatMm(group.lengthMm)}` : `1 peça de ${formatMm(group.lengthMm)}`
      return group.name ? `${base} (${group.name})` : base
    })
    .join(' + ')
}

export function detailedSequenceLabel(pieces: readonly SequencePiece[]): string {
  return pieces.map((piece) => piece.lengthMm).join(' + ')
}
