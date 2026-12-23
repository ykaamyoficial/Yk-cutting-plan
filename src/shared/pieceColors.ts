const PIECE_COLORS = [
  'var(--piece-color-1)',
  'var(--piece-color-2)',
  'var(--piece-color-3)',
  'var(--piece-color-4)',
  'var(--piece-color-5)',
  'var(--piece-color-6)',
  'var(--piece-color-7)',
  'var(--piece-color-8)',
]

interface PieceLike {
  lengthMm: number
}

interface BarLike {
  pieces: readonly PieceLike[]
}

/** Assigns a stable color per distinct piece length so the same measure keeps the same color across every bar in a plan. */
export function buildPieceColorMap(bars: readonly BarLike[]): Map<number, string> {
  const map = new Map<number, string>()
  for (const bar of bars) {
    for (const piece of bar.pieces) {
      if (!map.has(piece.lengthMm)) {
        map.set(piece.lengthMm, PIECE_COLORS[map.size % PIECE_COLORS.length] as string)
      }
    }
  }
  return map
}

/**
 * Color number `index`: the eight theme colors first, then generated hues spread by the
 * golden angle, so every measure of a plan gets its own color however many there are.
 */
export function distinctColor(index: number): string {
  if (index < PIECE_COLORS.length) return PIECE_COLORS[index] as string
  const n = index - PIECE_COLORS.length
  const hue = Math.round((n * 137.508 + 20) % 360)
  const lightness = [46, 58, 38][n % 3]
  return hslToHex(hue, 70, lightness as number)
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const s = saturation / 100
  const l = lightness / 100
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/** Same idea as buildPieceColorMap but keyed by an arbitrary string, for measures identified by more than one dimension (e.g. width×length sheet items). Every key gets a different color. */
export function buildColorMapByKey<T>(items: readonly T[], getKey: (item: T) => string): Map<string, string> {
  const map = new Map<string, string>()
  for (const item of items) {
    const key = getKey(item)
    if (!map.has(key)) {
      map.set(key, distinctColor(map.size))
    }
  }
  return map
}
