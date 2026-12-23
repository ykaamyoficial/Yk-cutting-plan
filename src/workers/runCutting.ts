import { optimizeLinearCut } from '../domain/cutting/optimizer'
import type { OptimizeLinearCutInput, OptimizeLinearCutOutput } from '../domain/cutting/types'
import { optimizeSheetCut } from '../domain/sheet-cutting/optimizeSheetCut'
import type { OptimizeSheetCutInput, OptimizeSheetCutOutput } from '../domain/sheet-cutting/types'
import CuttingWorker from './cutting.worker.ts?worker&inline'

type Reply = { id: number; ok: true; output: unknown } | { id: number; ok: false; error: string }

interface PendingJob {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  fallback: () => unknown
}

let worker: Worker | null = null
let workerBroken = false
let nextId = 1
const pending = new Map<number, PendingJob>()

function getWorker(): Worker | null {
  if (worker) return worker
  if (workerBroken || typeof Worker === 'undefined') return null
  try {
    worker = new CuttingWorker()
    worker.onmessage = (event: MessageEvent<Reply>) => {
      const reply = event.data
      const job = pending.get(reply.id)
      if (!job) return
      pending.delete(reply.id)
      if (reply.ok) job.resolve(reply.output)
      else job.reject(new Error(reply.error))
    }
    // If the browser refuses the worker (for example a strict page policy), finish the jobs here instead.
    worker.onerror = () => {
      workerBroken = true
      worker?.terminate()
      worker = null
      const jobs = [...pending.values()]
      pending.clear()
      for (const job of jobs) {
        try {
          job.resolve(job.fallback())
        } catch (error) {
          job.reject(error instanceof Error ? error : new Error(String(error)))
        }
      }
    }
    return worker
  } catch {
    return null
  }
}

function run<T>(kind: 'linear' | 'sheet', input: unknown, fallback: () => T): Promise<T> {
  const target = getWorker()
  // No Worker (tests, very old browsers): run here, after letting the screen paint.
  if (!target) return new Promise((resolve, reject) => setTimeout(() => {
    try {
      resolve(fallback())
    } catch (error) {
      reject(error)
    }
  }, 0))
  const id = nextId++
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject, fallback })
    target.postMessage({ id, kind, input })
  })
}

/** Runs the bar optimizer off the main thread, so the page stays responsive while it searches. */
export function runLinearCut(input: OptimizeLinearCutInput): Promise<OptimizeLinearCutOutput> {
  return run('linear', input, () => optimizeLinearCut(input))
}

/** Runs the sheet optimizer off the main thread. */
export function runSheetCut(input: OptimizeSheetCutInput): Promise<OptimizeSheetCutOutput> {
  return run('sheet', input, () => optimizeSheetCut(input))
}
