import { rectanglesIntersect, splitFreeRectangle } from './freeRectangleSplitter'
import { tryPlaceInExistingSheets, type WorkingSheet } from './maxRects'
import { pruneFreeRectangles } from './pruneFreeRectangles'
import type { ExpandedSheetPiece, FreeRectangle, SheetPiecePlacement } from './types'
import { solveLinear } from '../cutting/engine'

/**
 * Sheets in straight rows (or columns), the way a panel saw cuts them: the sheet is cut
 * across into strips, and each strip into pieces. Each strip takes the height of one
 * measure and is filled by a knapsack over the pieces that fit in it, choosing for every
 * measure the orientation that fills the strip best; the strip that wastes least is cut
 * first. Gaps left above shorter pieces are filled afterwards with the usual MaxRects
 * placement. Prices per measure (sequential value correction, as in the bar engine) are
 * raised for measures that ended up on wasteful sheets, so that later plans built over
 * the whole order place them first. Written from scratch; no outside code.
 */

export interface SheetGeometry {
  sheetWidthMm: number
  sheetHeightMm: number
  kerfMm: number
}

interface MeasureType {
  itemId: string
  widthMm: number
  heightMm: number
  allowRotation: boolean
  pieces: ExpandedSheetPiece[]
}

export function rebuildFreeRects(placements: readonly SheetPiecePlacement[], geometry: SheetGeometry): FreeRectangle[] {
  const { sheetWidthMm, sheetHeightMm, kerfMm } = geometry
  let free: FreeRectangle[] = [{ xMm: 0, yMm: 0, widthMm: sheetWidthMm + kerfMm, heightMm: sheetHeightMm + kerfMm }]
  for (const placement of placements) {
    const used: FreeRectangle = {
      xMm: placement.xMm,
      yMm: placement.yMm,
      widthMm: placement.widthMm + kerfMm,
      heightMm: placement.heightMm + kerfMm,
    }
    const next: FreeRectangle[] = []
    for (const rect of free) {
      if (rectanglesIntersect(rect, used)) next.push(...splitFreeRectangle(rect, used))
      else next.push(rect)
    }
    free = pruneFreeRectangles(next)
  }
  return free
}

function groupTypes(pieces: readonly ExpandedSheetPiece[]): MeasureType[] {
  const byId = new Map<string, MeasureType>()
  for (const piece of pieces) {
    let type = byId.get(piece.itemId)
    if (!type) {
      type = { itemId: piece.itemId, widthMm: piece.widthMm, heightMm: piece.heightMm, allowRotation: piece.allowRotation, pieces: [] }
      byId.set(piece.itemId, type)
    }
    type.pieces.push(piece)
  }
  return [...byId.values()]
}

interface StripChoice {
  height: number
  /** [type index, count, rotated] */
  parts: Array<[number, number, boolean]>
  value: number
}

/** Orientation of a measure inside a strip of virtual height h: the tallest that fits, as [virtual width, virtual height, rotated]. */
function orientationFor(type: MeasureType, kerf: number, h: number, maxWidth: number): [number, number, boolean] | null {
  const options: Array<[number, number, boolean]> = [[type.widthMm + kerf, type.heightMm + kerf, false]]
  if (type.allowRotation && type.widthMm !== type.heightMm) options.push([type.heightMm + kerf, type.widthMm + kerf, true])
  let best: [number, number, boolean] | null = null
  for (const option of options) {
    if (option[1] > h || option[0] > maxWidth) continue
    if (!best || option[1] > best[1] || (option[1] === best[1] && option[0] < best[0])) best = option
  }
  return best
}

/** Bounded knapsack over strip width (binary split of counts), maximising priced area. */
function fillStrip(
  types: readonly MeasureType[],
  counts: readonly number[],
  prices: readonly number[],
  kerf: number,
  h: number,
  width: number,
): StripChoice {
  const items: Array<{ type: number; copies: number; w: number; value: number; rotated: boolean }> = []
  types.forEach((type, t) => {
    const count = counts[t] as number
    if (count <= 0) return
    const orientation = orientationFor(type, kerf, h, width)
    if (!orientation) return
    const [w, oh, rotated] = orientation
    // Much shorter pieces would leave most of the strip empty; they go into the gaps later.
    if (oh < 0.6 * h) return
    const maxCopies = Math.min(count, Math.floor(width / w))
    const unitValue = (prices[t] as number) * w * oh
    let remaining = maxCopies
    for (let chunk = 1; remaining > 0; chunk *= 2) {
      const copies = Math.min(chunk, remaining)
      items.push({ type: t, copies, w: w * copies, value: unitValue * copies, rotated })
      remaining -= copies
    }
  })
  if (items.length === 0) return { height: h, parts: [], value: 0 }
  // Scale widths by their common divisor to keep the table small.
  let unit = width
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
  for (const item of items) unit = gcd(unit, item.w)
  const cap = Math.floor(width / unit)
  const best = new Float64Array(cap + 1)
  const choice: Int32Array[] = items.map(() => new Int32Array(cap + 1))
  items.forEach((item, i) => {
    const w = item.w / unit
    const row = choice[i] as Int32Array
    for (let c = cap; c >= w; c--) {
      const candidate = (best[c - w] as number) + item.value
      if (candidate > (best[c] as number)) {
        best[c] = candidate
        row[c] = 1
      }
    }
  })
  const parts = new Map<string, [number, number, boolean]>()
  let c = cap
  for (let i = items.length - 1; i >= 0; i--) {
    if ((choice[i] as Int32Array)[c] === 1) {
      const item = items[i] as (typeof items)[number]
      const key = `${item.type}`
      const part = parts.get(key) ?? [item.type, 0, item.rotated]
      part[1] += item.copies
      parts.set(key, part)
      c -= item.w / unit
    }
  }
  return { height: h, parts: [...parts.values()], value: best[cap] as number }
}

/** Quick estimate for every strip height (tallest pieces first); returns the best few heights. */
function shortlistHeights(
  view: readonly MeasureType[],
  counts: readonly number[],
  prices: readonly number[],
  kerf: number,
  heights: ReadonlySet<number>,
  SW: number,
  keep: number,
): number[] {
  const estimates = [...heights].map((h) => {
    let width = 0
    let area = 0
    const fitting = view
      .map((type, t) => ({ t, o: orientationFor(type, kerf, h, SW) }))
      .filter((entry) => entry.o && (counts[entry.t] as number) > 0 && entry.o[1] >= 0.6 * h)
      .sort((a, b) => b.o![1] - a.o![1] || b.o![0] - a.o![0])
    for (const { t, o } of fitting) {
      const [w, oh] = o!
      const copies = Math.min(counts[t] as number, Math.floor((SW - width) / w))
      width += copies * w
      area += copies * w * oh * (prices[t] as number)
    }
    return { h, score: area / (SW * h) }
  })
  estimates.sort((a, b) => b.score - a.score)
  return estimates.slice(0, keep).map((entry) => entry.h)
}

/** One sheet in strips; returns the sheet and how many pieces of each measure it used. */
function buildStripSheet(
  types: readonly MeasureType[],
  counts: number[],
  prices: readonly number[],
  geometry: SheetGeometry,
  transpose: boolean,
  used: number[],
  slow: () => boolean,
): WorkingSheet {
  const kerf = geometry.kerfMm
  const SW = (transpose ? geometry.sheetHeightMm : geometry.sheetWidthMm) + kerf
  const SH = (transpose ? geometry.sheetWidthMm : geometry.sheetHeightMm) + kerf
  const view = transpose
    ? types.map((t) => ({ ...t, widthMm: t.heightMm, heightMm: t.widthMm }))
    : (types as MeasureType[])
  const placements: SheetPiecePlacement[] = []
  let y = 0
  for (;;) {
    const room = SH - y
    const heights = new Set<number>()
    view.forEach((type, t) => {
      if ((counts[t] as number) <= 0) return
      for (const [w, h] of [
        [type.widthMm + kerf, type.heightMm + kerf],
        ...(type.allowRotation ? [[type.heightMm + kerf, type.widthMm + kerf]] : []),
      ] as Array<[number, number]>) {
        if (h <= room && w <= SW) heights.add(h)
      }
    })
    if (heights.size === 0) break
    const shortlist = shortlistHeights(view, counts, prices, kerf, heights, SW, slow() ? 1 : 4)
    let best: StripChoice | null = null
    let bestScore = 0
    for (const h of shortlist) {
      const strip = fillStrip(view, counts, prices, kerf, h, SW)
      if (strip.parts.length === 0) continue
      const score = strip.value / (SW * h)
      if (score > bestScore + 1e-12 || (Math.abs(score - bestScore) <= 1e-12 && best && strip.value > best.value)) {
        bestScore = score
        best = strip
      }
    }
    if (!best) break
    let x = 0
    for (const [t, count, rotated] of best.parts) {
      const type = view[t] as MeasureType
      const original = types[t] as MeasureType
      const w = (rotated ? type.heightMm : type.widthMm) + kerf
      for (let i = 0; i < count; i++) {
        const piece = original.pieces[used[t] as number] as ExpandedSheetPiece
        used[t] = (used[t] as number) + 1
        counts[t] = (counts[t] as number) - 1
        // Size as drawn in the (possibly transposed) view, mapped back to the real sheet.
        const vw = w - kerf
        const vh = rotated ? type.widthMm : type.heightMm
        const placed = transpose ? { xMm: y, yMm: x, widthMm: vh, heightMm: vw } : { xMm: x, yMm: y, widthMm: vw, heightMm: vh }
        const drawnRotated = piece.widthMm !== piece.heightMm && placed.widthMm !== piece.widthMm
        placements.push({
          instanceId: piece.instanceId,
          itemId: piece.itemId,
          xMm: placed.xMm,
          yMm: placed.yMm,
          widthMm: placed.widthMm,
          heightMm: placed.heightMm,
          originalWidthMm: piece.originalWidthMm,
          originalHeightMm: piece.originalHeightMm,
          rotated: drawnRotated,
        })
        x += w
      }
    }
    y += best.height
  }
  return { placements, freeRects: rebuildFreeRects(placements, geometry) }
}

/**
 * A whole plan in strips, sheet after sheet. After the strips, the gaps of each sheet are
 * filled with the remaining pieces (largest first, MaxRects placement).
 */
export function stripPlan(
  pieces: readonly ExpandedSheetPiece[],
  geometry: SheetGeometry,
  prices: readonly number[] | null,
  transpose: boolean,
  /** After this time the strips use only the quick estimate. */
  deadline = Infinity,
  now: () => number = () => Date.now(),
): { sheets: WorkingSheet[]; types: MeasureType[] } {
  const slow = () => now() > deadline
  const types = groupTypes(pieces)
  const counts = types.map((type) => type.pieces.length)
  const used = types.map(() => 0)
  const price = prices ?? types.map(() => 1)
  const sheets: WorkingSheet[] = []
  while (counts.some((count) => count > 0)) {
    const sheet = buildStripSheet(types, counts, price, geometry, transpose, used, slow)
    // Fill the gaps of this sheet with what is left, largest first.
    const rest: Array<{ type: number; piece: ExpandedSheetPiece }> = []
    types.forEach((type, t) => {
      for (let i = used[t] as number; i < type.pieces.length; i++) rest.push({ type: t, piece: type.pieces[i] as ExpandedSheetPiece })
    })
    rest.sort((a, b) => b.piece.widthMm * b.piece.heightMm - a.piece.widthMm * a.piece.heightMm)
    const takenNow = new Set<string>()
    for (const { type, piece } of rest) {
      if (tryPlaceInExistingSheets([sheet], piece, geometry.kerfMm, 'best-short-side')) {
        takenNow.add(piece.instanceId)
        counts[type] = (counts[type] as number) - 1
      }
    }
    // Keep the "next unused piece" bookkeeping right: move gap-filled pieces to the front.
    if (takenNow.size > 0) {
      types.forEach((type, t) => {
        const head = type.pieces.slice(0, used[t] as number)
        const tail = type.pieces.slice(used[t] as number)
        const filled = tail.filter((piece) => takenNow.has(piece.instanceId))
        const left = tail.filter((piece) => !takenNow.has(piece.instanceId))
        type.pieces = [...head, ...filled, ...left]
        used[t] = (used[t] as number) + filled.length
      })
    }
    if (sheet.placements.length === 0) throw new Error('sheet_cut_piece_does_not_fit')
    sheets.push(sheet)
  }
  return { sheets, types }
}

/** Index of each measure in `stripPlan`'s type order, for the value-correction prices. */
export function measureOrder(pieces: readonly ExpandedSheetPiece[]): string[] {
  return groupTypes(pieces).map((type) => type.itemId)
}

/**
 * Whether a sheet can be cut with straight cuts from edge to edge only (guillotine): some
 * straight cut across the region crosses no piece, and the same holds for both halves.
 */
export function isGuillotine(placements: readonly SheetPiecePlacement[], kerfMm: number): boolean {
  const rects = placements.map((p) => ({ x: p.xMm, y: p.yMm, x2: p.xMm + p.widthMm + kerfMm, y2: p.yMm + p.heightMm + kerfMm }))
  const check = (group: typeof rects): boolean => {
    if (group.length <= 1) return true
    for (const axis of ['x', 'y'] as const) {
      const start = axis === 'x' ? (r: (typeof rects)[number]) => r.x : (r: (typeof rects)[number]) => r.y
      const end = axis === 'x' ? (r: (typeof rects)[number]) => r.x2 : (r: (typeof rects)[number]) => r.y2
      const sorted = [...group].sort((a, b) => start(a) - start(b))
      let reach = end(sorted[0] as (typeof rects)[number])
      for (let i = 1; i < sorted.length; i++) {
        const r = sorted[i] as (typeof rects)[number]
        if (start(r) >= reach) {
          return check(sorted.slice(0, i)) && check(sorted.slice(i))
        }
        reach = Math.max(reach, end(r))
      }
    }
    return false
  }
  return check(rects)
}

/**
 * Finite best strip (after Berkey and Wang; Lodi, Martello and Vigo): first the whole order
 * is cut into strips across the sheet width, each the strip that wastes least; then the
 * strips are put on sheets as a one-dimensional problem on their heights, filling each
 * sheet with the set of strips that leaves the least height unused (subset-sum). Unlike
 * sheet-by-sheet strips, strips from anywhere in the order can share a sheet.
 */
export function finiteBestStripPlan(
  pieces: readonly ExpandedSheetPiece[],
  geometry: SheetGeometry,
  prices: readonly number[] | null,
  transpose: boolean,
  deadline = Infinity,
  now: () => number = () => Date.now(),
): WorkingSheet[] {
  const types = groupTypes(pieces)
  const counts = types.map((type) => type.pieces.length)
  const used = types.map(() => 0)
  const price = prices ?? types.map(() => 1)
  const kerf = geometry.kerfMm
  const SW = (transpose ? geometry.sheetHeightMm : geometry.sheetWidthMm) + kerf
  const SH = (transpose ? geometry.sheetWidthMm : geometry.sheetHeightMm) + kerf
  const view = transpose ? types.map((t) => ({ ...t, widthMm: t.heightMm, heightMm: t.widthMm })) : types

  // 1. Strips.
  const strips: Array<{ height: number; pieces: Array<{ piece: ExpandedSheetPiece; x: number; w: number; h: number }> }> = []
  while (counts.some((count) => count > 0)) {
    const heights = new Set<number>()
    view.forEach((type, t) => {
      if ((counts[t] as number) <= 0) return
      for (const [w, h] of [
        [type.widthMm + kerf, type.heightMm + kerf],
        ...(type.allowRotation ? [[type.heightMm + kerf, type.widthMm + kerf]] : []),
      ] as Array<[number, number]>) {
        if (h <= SH && w <= SW) heights.add(h)
      }
    })
    let best: StripChoice | null = null
    let bestScore = -1
    for (const h of shortlistHeights(view, counts, price, kerf, heights, SW, now() > deadline ? 2 : 12)) {
      const strip = fillStrip(view, counts, price, kerf, h, SW)
      if (strip.parts.length === 0) continue
      const score = strip.value / (SW * h)
      if (score > bestScore + 1e-12 || (Math.abs(score - bestScore) <= 1e-12 && best && strip.value > best.value)) {
        bestScore = score
        best = strip
      }
    }
    if (!best) throw new Error('sheet_cut_piece_does_not_fit')
    let x = 0
    const placed: Array<{ piece: ExpandedSheetPiece; x: number; w: number; h: number }> = []
    for (const [t, count, rotated] of best.parts) {
      const type = view[t] as MeasureType
      const w = (rotated ? type.heightMm : type.widthMm) + kerf
      const h = rotated ? type.widthMm : type.heightMm
      for (let i = 0; i < count; i++) {
        const piece = (types[t] as MeasureType).pieces[used[t] as number] as ExpandedSheetPiece
        used[t] = (used[t] as number) + 1
        counts[t] = (counts[t] as number) - 1
        placed.push({ piece, x, w: w - kerf, h })
        x += w
      }
    }
    strips.push({ height: best.height, pieces: placed })
  }

  // 2. Strips on sheets: a one-dimensional problem on their heights, solved with the bar
  //    engine (column generation, value correction, exact search), the only part the two
  //    cutting modules share. Identical strips are grouped into one kind.
  const groups = new Map<string, number[]>()
  strips.forEach((strip, index) => {
    const key = `${strip.height}|${strip.pieces.map((p) => `${p.piece.itemId}:${p.w}`).join(',')}`
    const list = groups.get(key) ?? []
    list.push(index)
    groups.set(key, list)
  })
  const kinds = [...groups.values()]
  const kindHeight = kinds.map((list) => (strips[list[0] as number] as (typeof strips)[number]).height)
  const solved = solveLinear({
    weights: kindHeight,
    demands: kinds.map((list) => list.length),
    capacity: SH,
    deadline: Math.max(deadline, now() + 30),
    now,
  })
  const bestBins = solved.bins
  const nextOfKind = kinds.map(() => 0)
  const sheets: WorkingSheet[] = []
  for (const bin of bestBins as number[][]) {
    const chosen = bin.map((kind) => {
      const index = (kinds[kind] as number[])[nextOfKind[kind] as number] as number
      nextOfKind[kind] = (nextOfKind[kind] as number) + 1
      return index
    })
    const placements: SheetPiecePlacement[] = []
    let y = 0
    for (const index of chosen.sort((a, b) => (strips[b] as (typeof strips)[number]).height - (strips[a] as (typeof strips)[number]).height)) {
      const strip = strips[index] as (typeof strips)[number]
      for (const { piece, x, w, h } of strip.pieces) {
        const real = transpose ? { xMm: y, yMm: x, widthMm: h, heightMm: w } : { xMm: x, yMm: y, widthMm: w, heightMm: h }
        placements.push({
          instanceId: piece.instanceId,
          itemId: piece.itemId,
          ...real,
          originalWidthMm: piece.originalWidthMm,
          originalHeightMm: piece.originalHeightMm,
          rotated: piece.widthMm !== piece.heightMm && real.widthMm !== piece.widthMm,
        })
      }
      y += strip.height
    }
    sheets.push({ placements, freeRects: rebuildFreeRects(placements, geometry) })
  }
  return sheets
}
