import { readFileSync, writeFileSync } from 'node:fs'
import { it } from 'vitest'
import { optimizeLinearCut } from '../src/domain/cutting/optimizer'
import { optimizeSheetCut } from '../src/domain/sheet-cutting/optimizeSheetCut'

/**
 * Leftovers audit: each case runs without extra stock and with it. Results go to
 * BENCH_OUT for bench/audit/check_leftovers.py, which checks them on its own.
 */
it('runs the leftovers cases', () => {
  const cases = JSON.parse(readFileSync(process.env.CASES as string, 'utf8')) as any[]
  const timeLimitMs = Number(process.env.TIME_LIMIT_MS ?? 1500)
  const out: unknown[] = []
  for (const c of cases) {
    if (c.kind === 'linear') {
      const items = c.items.map(([lengthMm, quantity]: number[]) => ({ lengthMm, quantity }))
      const base = { stockLengthMm: c.stock, kerfMm: c.kerf, items, timeLimitMs }
      const plain = optimizeLinearCut(base)
      const extraStocks = c.extras.map((e: any) => ({ id: e.id, lengthMm: e.len, quantity: e.q, kind: e.kind }))
      const t = performance.now()
      const withExtras = optimizeLinearCut({ ...base, extraStocks })
      out.push({
        name: c.name,
        ms: Math.round(performance.now() - t),
        plain: plain.bars.map((b) => ({ len: c.stock, kind: 'new', pieces: b.pieces.map((p) => p.lengthMm) })),
        extras: withExtras.bars.map((b) => ({ len: b.stockLengthMm ?? c.stock, kind: b.stockKind ?? 'new', id: b.stockId ?? null, pieces: b.pieces.map((p) => p.lengthMm) })),
      })
    } else {
      const items = c.items.map(([widthMm, heightMm, quantity]: number[], i: number) => ({ id: `m${i}`, widthMm, heightMm, quantity, allowRotation: c.rotation }))
      const base = { sheetWidthMm: c.sheet[0], sheetHeightMm: c.sheet[1], kerfMm: c.kerf, edgeMarginMm: c.edgeMargin, items, timeLimitMs }
      const plain = optimizeSheetCut(base)
      const extraStocks = c.extras.map((e: any) => ({ id: e.id, widthMm: e.w, heightMm: e.h, quantity: e.q, kind: e.kind }))
      const t = performance.now()
      const withExtras = optimizeSheetCut({ ...base, extraStocks })
      const dump = (sheets: any[]) =>
        sheets.map((s) => ({
          w: s.stockWidthMm ?? c.sheet[0],
          h: s.stockHeightMm ?? c.sheet[1],
          kind: s.stockKind ?? 'new',
          id: s.stockId ?? null,
          pieces: s.placements.map((p: any) => [p.itemId, p.xMm, p.yMm, p.widthMm, p.heightMm, p.rotated]),
        }))
      out.push({ name: c.name, ms: Math.round(performance.now() - t), plain: dump(plain.sheets), extras: dump(withExtras.sheets) })
    }
  }
  writeFileSync(process.env.BENCH_OUT as string, JSON.stringify(out))
})
