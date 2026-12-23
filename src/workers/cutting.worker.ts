/// <reference lib="webworker" />
import { optimizeLinearCut } from '../domain/cutting/optimizer'
import type { OptimizeLinearCutInput } from '../domain/cutting/types'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import type { OptimizeSheetCutInput } from '../domain/sheet-cutting/types'

export type CuttingJob =
  | { id: number; kind: 'linear'; input: OptimizeLinearCutInput }
  | { id: number; kind: 'sheet'; input: OptimizeSheetCutInput }

self.onmessage = (event: MessageEvent<CuttingJob>) => {
  const job = event.data
  try {
    const output = job.kind === 'linear' ? optimizeLinearCut(job.input) : optimizeSheetCut(job.input)
    self.postMessage({ id: job.id, ok: true, output })
  } catch (error) {
    self.postMessage({ id: job.id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}
