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
  for (const testCase of cases) {
    const start = performance.now()
    let count: number
    let status = ''
    let bound: number | undefined
    if (testCase.kind === 'linear') {
      const output = linear.optimizeLinearCut({
        stockLengthMm: testCase.stock,
        kerfMm: testCase.kerf,
        items: testCase.items.map(([lengthMm, quantity]) => ({ lengthMm, quantity })),
        timeLimitMs,
      })
      count = output.requiredStockCount
      status = output.optimizationStatus
      bound = output.lowerBoundStockCount
    } else {
      const output = sheet.optimizeSheetCut({
        sheetWidthMm: testCase.sheet![0],
        sheetHeightMm: testCase.sheet![1],
        kerfMm: testCase.kerf,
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
      status = output.optimizationStatus ?? ''
      bound = output.lowerBoundSheetCount
    }
    results.push({ name: testCase.name, count, bound, ms: Math.round(performance.now() - start), status })
  }
  writeFileSync(outFile, JSON.stringify(results, null, 1))
})
