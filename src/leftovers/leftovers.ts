import { createContext, useContext } from 'react'
import type { CuttingPlanResult } from '../domain/cutting/types'
import type { OptimizeSheetCutOutput } from '../domain/sheet-cutting/types'

export type LeftoverKind = 'linear' | 'sheet'

/**
 * A piece kept in the shop to use in a later plan. Bars have only a length;
 * sheets have a width and a length.
 */
export interface StoredLeftover {
  id: string
  kind: LeftoverKind
  /** Material name as typed in the plan (may be empty). */
  material: string
  lengthMm: number
  widthMm: number | null
  quantity: number
  /** ISO date when it was saved. */
  savedAt: string
}

export type NewLeftover = Omit<StoredLeftover, 'id' | 'savedAt'>

/** Default: pieces under 300 mm (or a sheet piece with a side under 300 mm) aren't worth keeping. */
export const DEFAULT_MIN_LEFTOVER_MM = 300
/** How many different leftovers the list keeps. */
export const LEFTOVER_LIMIT = 300

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

export function isStoredLeftoverList(value: unknown): value is StoredLeftover[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => {
      const item = entry as Partial<StoredLeftover> | null
      return (
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        (item.kind === 'linear' || item.kind === 'sheet') &&
        typeof item.material === 'string' &&
        isPositiveInt(item.lengthMm) &&
        (item.widthMm === null || isPositiveInt(item.widthMm)) &&
        isPositiveInt(item.quantity) &&
        typeof item.savedAt === 'string'
      )
    })
  )
}

function sameMaterial(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR')
}

function samePiece(a: NewLeftover, b: NewLeftover): boolean {
  if (a.kind !== b.kind || !sameMaterial(a.material, b.material)) return false
  if (a.kind === 'linear') return a.lengthMm === b.lengthMm
  // A sheet piece is the same whichever way it is turned.
  const [a1, a2] = [Math.min(a.widthMm ?? 0, a.lengthMm), Math.max(a.widthMm ?? 0, a.lengthMm)]
  const [b1, b2] = [Math.min(b.widthMm ?? 0, b.lengthMm), Math.max(b.widthMm ?? 0, b.lengthMm)]
  return a1 === b1 && a2 === b2
}

/** Adds pieces to the list, joining equal pieces of the same material into one line. */
export function addLeftovers(list: readonly StoredLeftover[], pieces: readonly NewLeftover[], makeId: () => string, now: Date): StoredLeftover[] {
  const out = list.map((item) => ({ ...item }))
  for (const piece of pieces) {
    if (!isPositiveInt(piece.quantity) || !isPositiveInt(piece.lengthMm)) continue
    const existing = out.find((item) => samePiece(item, piece))
    if (existing) existing.quantity += piece.quantity
    else out.push({ ...piece, material: piece.material.trim(), id: makeId(), savedAt: now.toISOString() })
  }
  return out.slice(0, LEFTOVER_LIMIT)
}

/** Takes used pieces off the list (by id and count); lines that reach zero go away. */
export function takeLeftovers(list: readonly StoredLeftover[], used: ReadonlyMap<string, number>): StoredLeftover[] {
  return list
    .map((item) => ({ ...item, quantity: item.quantity - (used.get(item.id) ?? 0) }))
    .filter((item) => item.quantity > 0)
}

/** Stored leftovers that fit a plan: same kind and, when the plan names a material, the same material. */
export function leftoversForPlan(list: readonly StoredLeftover[], kind: LeftoverKind, material: string): StoredLeftover[] {
  return list.filter((item) => item.kind === kind && (material.trim() === '' || item.material.trim() === '' || sameMaterial(item.material, material)))
}

/** Counts, per saved leftover, how many the result uses (through the plan rows taken from the list). */
export function usedFromList(
  rows: ReadonlyArray<{ id: string; sourceId?: string }> | undefined,
  usedStockIds: ReadonlyArray<string | undefined>,
): Map<string, number> {
  const sourceOf = new Map((rows ?? []).filter((row) => row.sourceId).map((row) => [row.id, row.sourceId as string]))
  const used = new Map<string, number>()
  for (const id of usedStockIds) {
    const source = id ? sourceOf.get(id) : undefined
    if (source) used.set(source, (used.get(source) ?? 0) + 1)
  }
  return used
}

/** What is left of each bar after the cut, when it is at least `minMm` long. */
export function barOffcuts(result: CuttingPlanResult, minMm: number): Array<{ lengthMm: number; quantity: number }> {
  const counts = new Map<number, number>()
  for (const bar of result.bars) {
    if (bar.leftoverMm >= minMm && bar.leftoverMm > 0) counts.set(bar.leftoverMm, (counts.get(bar.leftoverMm) ?? 0) + 1)
  }
  return [...counts].map(([lengthMm, quantity]) => ({ lengthMm, quantity })).sort((a, b) => b.lengthMm - a.lengthMm)
}

/**
 * The clean rectangles left on each sheet after the cut, when both sides are at
 * least `minMm`: the strip beyond the last column of pieces (full height) and the
 * strip above the pieces under it. One saw cut (kerf) separates each from the pieces.
 * The edge margin stays off: a leftover is measured inside it.
 */
export function sheetOffcuts(result: OptimizeSheetCutOutput, mainWidthMm: number, mainHeightMm: number, kerfMm: number, minMm: number): Array<{ widthMm: number; lengthMm: number; quantity: number }> {
  const margin = result.edgeMarginMm ?? 0
  const counts = new Map<string, { widthMm: number; lengthMm: number; quantity: number }>()
  const add = (w: number, h: number) => {
    if (w < minMm || h < minMm) return
    const key = `${w}x${h}`
    const entry = counts.get(key)
    if (entry) entry.quantity++
    else counts.set(key, { widthMm: w, lengthMm: h, quantity: 1 })
  }
  for (const sheet of result.sheets) {
    const W = sheet.stockWidthMm ?? mainWidthMm
    const H = sheet.stockHeightMm ?? mainHeightMm
    if (sheet.placements.length === 0) continue
    const maxX = Math.max(...sheet.placements.map((p) => p.xMm + p.widthMm))
    const maxY = Math.max(...sheet.placements.map((p) => p.yMm + p.heightMm))
    // Strip to the right of the pieces, the full usable height.
    add(Math.floor(W - margin - maxX - kerfMm), Math.floor(H - 2 * margin))
    // Strip above the pieces, as wide as the pieces.
    add(Math.floor(maxX - margin), Math.floor(H - margin - maxY - kerfMm))
  }
  return [...counts.values()].sort((a, b) => b.widthMm * b.lengthMm - a.widthMm * a.lengthMm)
}

/**
 * Where the saved list lives. `cloud`: Premium, in the account. `preview`: the
 * preview only, kept in this browser so the Premium list can be tried.
 * `locked`: not Premium, so plans can't use or update a saved list.
 */
export type LeftoversAccess = 'cloud' | 'preview' | 'locked'

export interface LeftoversState {
  access: LeftoversAccess
  /** The list plans can use (empty when locked). */
  leftovers: StoredLeftover[]
  loading: boolean
  error: string | null
  /** Pieces saved in this browser before the list became Premium, kept until they can go to the cloud. */
  deviceWaiting: StoredLeftover[]
  add: (pieces: NewLeftover[]) => Promise<{ error: string | null }>
  take: (used: ReadonlyMap<string, number>) => Promise<{ error: string | null }>
  remove: (id: string) => Promise<{ error: string | null }>
  /** Premium: sends the pieces waiting in this browser to the account. */
  moveDeviceToCloud: () => Promise<{ error: string | null }>
}

/** Rows to write so the stored list becomes `next`: new rows, changed counts and rows gone. */
export function diffLeftovers(before: readonly StoredLeftover[], next: readonly StoredLeftover[]) {
  const old = new Map(before.map((item) => [item.id, item]))
  const now = new Map(next.map((item) => [item.id, item]))
  return {
    insert: next.filter((item) => !old.has(item.id)),
    update: next.filter((item) => old.has(item.id) && (old.get(item.id) as StoredLeftover).quantity !== item.quantity),
    remove: before.filter((item) => !now.has(item.id)).map((item) => item.id),
  }
}

export const LeftoversContext = createContext<LeftoversState | null>(null)

export function useLeftovers(): LeftoversState {
  const value = useContext(LeftoversContext)
  if (!value) throw new Error('useLeftovers precisa estar dentro de <LeftoversProvider>.')
  return value
}
