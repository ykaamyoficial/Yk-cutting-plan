import { readFileSync, writeFileSync } from 'node:fs'
import { it } from 'vitest'

/**
 * Cutting-engine benchmark. Engine folder comes from ENGINE_DIR (defaults to this repo's
 * src/domain), so an older copy of the engine can be measured on the same cases.
 * Results go to BENCH_OUT as JSON.
 */
interface Case {
  kind: 'linear' | 'sheet'
  name: string
  stock?: number
  sheet?: [number, number]
  kerf: number
  items: number[][]
  rotation?: boolean
  edgeMargin?: number
}

const engineDir = process.env.ENGINE_DIR ?? new URL('../src/domain', import.meta.url).pathname
const outFile = process.env.BENCH_OUT ?? '/tmp/bench-out.json'
const timeLimitMs = Number(process.env.TIME_LIMIT_MS ?? 5000)

it('runs the benchmark cases', async () => {
  const casesFile = process.env.CASES ?? new URL('../src/tests/fixtures/engineCases.json', import.meta.url).pathname
  const cases = JSON.parse(readFileSync(casesFile, 'utf8')) as Case[]
  const linear = await import(`${engineDir}/cutting/optimizer.ts`)
  const sheet = await import(`${engineDir}/sheet-cutting/optimizeSheetCut.ts`)
  const results = []
  const dumps: unknown[] = []
  for (const testCase of cases) {
    const start = performance.now()
    let count: number
    let status = ''
    let bound: number | undefined
    let usage: number | undefined
    let worst: number | undefined
    if (testCase.kind === 'linear') {
      const output = linear.optimizeLinearCut({
        stockLengthMm: testCase.stock,
        kerfMm: testCase.kerf,
        items: testCase.items.map(([lengthMm, quantity]) => ({ lengthMm, quantity })),
        timeLimitMs,
      })
      count = output.requiredStockCount
      dumps.push({ name: testCase.name, bars: output.bars.map((b: any) => b.pieces.map((p: any) => p.lengthMm)) })
      status = output.optimizationStatus
      bound = output.lowerBoundStockCount
    } else {
      const output = sheet.optimizeSheetCut({
        // An engine without edge margins gets the inner sheet instead (SHRINK_MARGIN=1).
        sheetWidthMm: testCase.sheet![0] - (process.env.SHRINK_MARGIN ? 2 * (testCase.edgeMargin ?? 0) : 0),
        sheetHeightMm: testCase.sheet![1] - (process.env.SHRINK_MARGIN ? 2 * (testCase.edgeMargin ?? 0) : 0),
        kerfMm: testCase.kerf,
        edgeMarginMm: process.env.SHRINK_MARGIN ? 0 : (testCase.edgeMargin ?? 0),
        items: testCase.items.map(([widthMm, heightMm, quantity], index) => ({
          id: `m${index}`,
          widthMm,
          heightMm,
          quantity,
          allowRotation: testCase.rotation ?? true,
        })),
        timeLimitMs,
      })
      count = output.requiredSheetCount
      dumps.push({ name: testCase.name, sheets: output.sheets.map((sh: any) => sh.placements.map((p: any) => [p.itemId, p.xMm, p.yMm, p.widthMm, p.heightMm, p.rotated ? 1 : 0])) })
      usage = output.utilizationPercentage
      worst = Math.min(...output.sheets.map((s: any) => s.utilizationPercentage))
      status = output.optimizationStatus ?? ''
      bound = output.lowerBoundSheetCount
    }
    results.push({ name: testCase.name, count, bound, usage, worst, ms: Math.round(performance.now() - start), status })
  }
  writeFileSync(outFile, JSON.stringify(results, null, 1))
  if (process.env.BENCH_DUMP) writeFileSync(process.env.BENCH_DUMP, JSON.stringify(dumps))
})
