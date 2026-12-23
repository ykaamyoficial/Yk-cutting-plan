/**
 * Linear cutting engine (one-dimensional cutting stock), version 2.
 *
 * Capacity model (unchanged app rule, see calculations.ts): every piece costs
 * its length plus one saw cut, so a bar of length L holds pieces whose
 * (length + kerf) add up to at most L. Pieces exactly as long as the bar are
 * handled by the caller (whole bar, no cut).
 *
 * Steps, all inside one time budget:
 * 1. Lower bounds: L1 (total length) and Martello-Toth L2.
 * 2. Several constructions: First Fit Decreasing, Best Fit Decreasing, and the
 *    Almox+ "pattern" builder (largest piece plus the best subset-sum fill,
 *    repeated while the demand allows).
 * 3. Sequential Value Correction (Mukhacheva & Belov): rebuilds the plan many
 *    times with a value-weighted knapsack, raising the value of pieces that
 *    were hard to fit, so later plans use fewer bars.
 * 4. Almox+ bar elimination: empties the emptiest bars into the others' slack.
 * 5. Exact search, top-down: tries to fit everything in one bar fewer than the
 *    best plan, until it succeeds (then tries again), proves it can't, or the
 *    time is up. Equal states are recognised with an order-free hash, and
 *    branches whose dead space exceeds the total slack are cut.
 * 6. Leftover concentration: with the bar count fixed, moves pieces so the
 *    leftovers gather in as few bars as possible (bigger, reusable offcuts).
 *
 * Pure and deterministic (seeded random numbers), so it can run in a Web Worker.
 */

export interface LinearEngineInput {
  /** Piece weights (length + kerf), one entry per distinct length, with how many are needed. */
  weights: number[]
  demands: number[]
  capacity: number
  deadline: number
  now: () => number
}

export interface LinearEngineOutput {
  /** Each bin lists the type indices it holds (one entry per piece). */
  bins: number[][]
  lowerBound: number
  provenOptimal: boolean
}

type Bin = number[]

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b]
  return Math.abs(a)
}

function binLoad(bin: Bin, weights: readonly number[]): number {
  let sum = 0
  for (const type of bin) sum += weights[type] as number
  return sum
}

function expand(demands: readonly number[]): number[] {
  const pieces: number[] = []
  demands.forEach((count, type) => {
    for (let i = 0; i < count; i++) pieces.push(type)
  })
  return pieces
}

// ---------------------------------------------------------------------------
// Lower bounds
// ---------------------------------------------------------------------------

export function lowerBound(weights: readonly number[], demands: readonly number[], capacity: number): number {
  let total = 0
  weights.forEach((w, t) => (total += w * (demands[t] as number)))
  let best = Math.max(total > 0 ? 1 : 0, Math.ceil(total / capacity))

  // Martello-Toth L2, over every distinct weight not above half the capacity (and 0).
  const alphas = new Set<number>([0])
  for (const w of weights) if (2 * w <= capacity) alphas.add(w)
  for (const alpha of alphas) {
    let n1 = 0
    let n2 = 0
    let slack2 = 0
    let sum3 = 0
    weights.forEach((w, t) => {
      const d = demands[t] as number
      if (w > capacity - alpha) n1 += d
      else if (2 * w > capacity) {
        n2 += d
        slack2 += (capacity - w) * d
      } else if (w >= alpha) sum3 += w * d
    })
    const bound = n1 + n2 + Math.max(0, Math.ceil((sum3 - slack2) / capacity))
    if (bound > best) best = bound
  }
  return best
}

// ---------------------------------------------------------------------------
// Constructions
// ---------------------------------------------------------------------------

function firstFitDecreasing(weights: readonly number[], demands: readonly number[], capacity: number, best: boolean): Bin[] {
  const bins: Bin[] = []
  const free: number[] = []
  for (const type of expand(demands)) {
    const w = weights[type] as number
    let chosen = -1
    for (let i = 0; i < bins.length; i++) {
      const room = free[i] as number
      if (room < w) continue
      if (!best) {
        chosen = i
        break
      }
      if (chosen === -1 || room < (free[chosen] as number)) chosen = i
    }
    if (chosen === -1) {
      bins.push([type])
      free.push(capacity - w)
    } else {
      bins[chosen]!.push(type)
      free[chosen] = (free[chosen] as number) - w
    }
  }
  return bins
}

/**
 * Bounded subset sum: the counts per type with the largest total weight that fits `room`.
 * Among equal totals, larger pieces win (they are processed first).
 */
function bestSubset(room: number, weights: readonly number[], available: readonly number[], unit: number): number[] {
  const counts = new Array<number>(weights.length).fill(0)
  const target = Math.floor(room / unit)
  if (target <= 0) return counts
  const blockType: number[] = []
  const blockSize: number[] = []
  weights.forEach((w, type) => {
    let left = Math.min(available[type] as number, Math.floor(room / w))
    let size = 1
    while (left > 0) {
      const take = Math.min(size, left)
      blockType.push(type)
      blockSize.push(take)
      left -= take
      size *= 2
    }
  })
  const reach = new Uint8Array(target + 1)
  const from = new Int32Array(target + 1).fill(-1)
  reach[0] = 1
  let bestSum = 0
  for (let b = 0; b < blockType.length; b++) {
    const step = ((weights[blockType[b] as number] as number) / unit) * (blockSize[b] as number)
    for (let s = target; s >= step; s--) {
      if (!reach[s] && reach[s - step]) {
        reach[s] = 1
        from[s] = b
        if (s > bestSum) bestSum = s
      }
    }
    if (bestSum === target) break
  }
  let s = bestSum
  while (s > 0) {
    const b = from[s] as number
    counts[blockType[b] as number] = (counts[blockType[b] as number] as number) + (blockSize[b] as number)
    s -= ((weights[blockType[b] as number] as number) / unit) * (blockSize[b] as number)
  }
  return counts
}

/** Almox+ pattern builder: largest remaining piece plus the best fill; the pattern is repeated while demand allows. */
function patternBuilder(weights: readonly number[], demands: readonly number[], capacity: number, unit: number, fixLargest: boolean): Bin[] {
  const remaining = [...demands]
  const bins: Bin[] = []
  for (;;) {
    const largest = remaining.findIndex((count) => count > 0)
    if (largest === -1) break
    let counts: number[]
    if (fixLargest) {
      const rest = [...remaining]
      rest[largest] = (rest[largest] as number) - 1
      counts = bestSubset(capacity - (weights[largest] as number), weights, rest, unit)
      counts[largest] = (counts[largest] as number) + 1
    } else {
      counts = bestSubset(capacity, weights, remaining, unit)
      if (counts.reduce((sum, c) => sum + c, 0) === 0) counts[largest] = 1
    }
    let repeats = Infinity
    counts.forEach((c, t) => {
      if (c > 0) repeats = Math.min(repeats, Math.floor((remaining[t] as number) / c))
    })
    const bin: Bin = []
    counts.forEach((c, t) => {
      for (let i = 0; i < c; i++) bin.push(t)
      remaining[t] = (remaining[t] as number) - c * repeats
    })
    for (let r = 0; r < repeats; r++) bins.push([...bin])
  }
  return bins
}

/** Value-weighted bounded knapsack (for Sequential Value Correction). */
function valueKnapsack(room: number, weights: readonly number[], values: readonly number[], available: readonly number[], unit: number): number[] {
  const counts = new Array<number>(weights.length).fill(0)
  const target = Math.floor(room / unit)
  const blockType: number[] = []
  const blockSize: number[] = []
  weights.forEach((w, type) => {
    let left = Math.min(available[type] as number, Math.floor(room / w))
    let size = 1
    while (left > 0) {
      const take = Math.min(size, left)
      blockType.push(type)
      blockSize.push(take)
      left -= take
      size *= 2
    }
  })
  if (blockType.length === 0) return counts
  const best = new Float64Array(target + 1)
  const take = new Uint8Array(blockType.length * (target + 1))
  for (let b = 0; b < blockType.length; b++) {
    const type = blockType[b] as number
    const size = blockSize[b] as number
    const step = ((weights[type] as number) / unit) * size
    const gain = (values[type] as number) * size
    const row = b * (target + 1)
    for (let s = target; s >= step; s--) {
      const candidate = (best[s - step] as number) + gain
      if (candidate > (best[s] as number) + 1e-9) {
        best[s] = candidate
        take[row + s] = 1
      }
    }
  }
  let s = target
  for (let b = blockType.length - 1; b >= 0; b--) {
    if (take[b * (target + 1) + s]) {
      const type = blockType[b] as number
      counts[type] = (counts[type] as number) + (blockSize[b] as number)
      s -= ((weights[type] as number) / unit) * (blockSize[b] as number)
    }
  }
  return counts
}


// ---------------------------------------------------------------------------
// Column generation (Gilmore-Gomory): LP lower bound and LP-rounding plans
// ---------------------------------------------------------------------------

interface LpSolution {
  value: number
  patterns: number[][]
  amounts: number[]
}

/**
 * Solves the linear relaxation of the cutting-stock model (min bars, each length
 * produced at least as often as needed) by revised simplex with column generation;
 * new cutting patterns come from a value knapsack on the dual prices.
 * Returns null when it runs out of time or iterations.
 */
function columnGeneration(
  weights: readonly number[],
  demands: readonly number[],
  capacity: number,
  unit: number,
  deadline: number,
  now: () => number,
): LpSolution | null {
  const m = weights.length
  // Basis columns: pattern vectors, or -(row+1) for a surplus column.
  const basis: Array<number[] | number> = []
  const binv: number[][] = []
  const x: number[] = []
  for (let i = 0; i < m; i++) {
    const a = new Array<number>(m).fill(0)
    a[i] = Math.floor(capacity / (weights[i] as number))
    basis.push(a)
    const row = new Array<number>(m).fill(0)
    row[i] = 1 / (a[i] as number)
    binv.push(row)
    x.push((demands[i] as number) / (a[i] as number))
  }
  const cost = (column: number[] | number) => (typeof column === 'number' ? 0 : 1)

  for (let iteration = 0; iteration < 3000; iteration++) {
    if (now() > deadline) return null
    // Duals y = c_B * B^-1
    const y = new Array<number>(m).fill(0)
    for (let r = 0; r < m; r++) {
      const c = cost(basis[r] as number[] | number)
      if (c === 0) continue
      const row = binv[r] as number[]
      for (let i = 0; i < m; i++) y[i] = (y[i] as number) + c * (row[i] as number)
    }
    // Entering column: a surplus column with negative dual, or the best knapsack pattern.
    let entering: number[] | number | null = null
    let column: number[] = []
    const negative = y.findIndex((value) => value < -1e-9)
    if (negative !== -1) {
      entering = -(negative + 1)
      column = new Array<number>(m).fill(0)
      column[negative] = -1
    } else {
      const pattern = valueKnapsack(capacity, weights, y, demands, unit)
      let gain = 0
      pattern.forEach((count, i) => (gain += count * (y[i] as number)))
      if (gain <= 1 + 1e-9) break
      entering = pattern
      column = pattern
    }
    // d = B^-1 * column
    const d = binv.map((row) => row.reduce((sum, value, i) => sum + value * (column[i] as number), 0))
    let leave = -1
    let theta = Infinity
    for (let r = 0; r < m; r++) {
      const dr = d[r] as number
      if (dr > 1e-12) {
        const ratio = (x[r] as number) / dr
        if (ratio < theta - 1e-12) {
          theta = ratio
          leave = r
        }
      }
    }
    if (leave === -1) return null
    for (let r = 0; r < m; r++) x[r] = (x[r] as number) - theta * (d[r] as number)
    x[leave] = theta
    const pivot = d[leave] as number
    const pivotRow = (binv[leave] as number[]).map((value) => value / pivot)
    for (let r = 0; r < m; r++) {
      if (r === leave) continue
      const factor = d[r] as number
      if (factor === 0) continue
      const row = binv[r] as number[]
      for (let i = 0; i < m; i++) row[i] = (row[i] as number) - factor * (pivotRow[i] as number)
    }
    binv[leave] = pivotRow
    basis[leave] = entering
  }

  const patterns: number[][] = []
  const amounts: number[] = []
  let value = 0
  basis.forEach((column, r) => {
    if (typeof column === 'number') return
    const amount = Math.max(0, x[r] as number)
    value += amount
    if (amount > 1e-9) {
      patterns.push(column)
      amounts.push(amount)
    }
  })
  return { value, patterns, amounts }
}

/** LP rounding: takes the whole part of each LP pattern (trimmed to the demand), then packs the rest. */
function roundLp(
  lp: LpSolution,
  weights: readonly number[],
  demands: readonly number[],
  capacity: number,
  unit: number,
): Bin[] {
  const remaining = [...demands]
  const bins: Bin[] = []
  const order = lp.amounts.map((_, i) => i).sort((a, b) => (lp.amounts[b] as number) - (lp.amounts[a] as number))
  for (const p of order) {
    const pattern = lp.patterns[p] as number[]
    const times = Math.floor((lp.amounts[p] as number) + 1e-9)
    for (let t = 0; t < times; t++) {
      const bin: Bin = []
      pattern.forEach((count, type) => {
        const take = Math.min(count, remaining[type] as number)
        for (let i = 0; i < take; i++) bin.push(type)
        remaining[type] = (remaining[type] as number) - take
      })
      if (bin.length > 0) bins.push(bin)
    }
  }
  const residual = patternBuilder(weights, remaining, capacity, unit, true)
  return [...bins, ...residual]
}

// ---------------------------------------------------------------------------
// Improvement
// ---------------------------------------------------------------------------

/** Almox+ elimination: empties the least-loaded bars into the others' slack (best fit). Never loses a piece. */
function eliminateBins(bins: Bin[], weights: readonly number[], capacity: number): Bin[] {
  const current = bins.map((bin) => [...bin])
  let removed = true
  while (removed && current.length > 1) {
    removed = false
    const loads = current.map((bin) => binLoad(bin, weights))
    const order = current.map((_, i) => i).sort((a, b) => (loads[a] as number) - (loads[b] as number))
    for (const j of order.slice(0, 60)) {
      const free = loads.map((load) => capacity - load)
      const pieces = [...current[j]!].sort((a, b) => (weights[b] as number) - (weights[a] as number))
      const moves: Array<[number, number]> = []
      let ok = true
      for (const type of pieces) {
        const w = weights[type] as number
        let target = -1
        for (let i = 0; i < current.length; i++) {
          if (i === j || (free[i] as number) < w) continue
          if (target === -1 || (free[i] as number) < (free[target] as number)) target = i
        }
        if (target === -1) {
          ok = false
          break
        }
        free[target] = (free[target] as number) - w
        moves.push([type, target])
      }
      if (!ok) continue
      for (const [type, target] of moves) current[target]!.push(type)
      current.splice(j, 1)
      removed = true
      break
    }
  }
  return current
}

/** Leftover concentration: with the bar count fixed, gathers the free space in as few bars as possible. */
function concentrateLeftovers(bins: Bin[], weights: readonly number[], capacity: number): Bin[] {
  const current = bins.map((bin) => [...bin])
  const free = current.map((bin) => capacity - binLoad(bin, weights))
  let improved = true
  let rounds = 0
  while (improved && rounds < 50) {
    improved = false
    rounds++
    const order = current.map((_, i) => i).sort((a, b) => (free[b] as number) - (free[a] as number))
    const source = order[0] as number
    const pieces = [...current[source]!].sort((a, b) => (weights[a] as number) - (weights[b] as number))
    for (const type of pieces) {
      const w = weights[type] as number
      let target = -1
      for (let i = 0; i < current.length; i++) {
        if (i === source || (free[i] as number) < w) continue
        if (target === -1 || (free[i] as number) < (free[target] as number)) target = i
      }
      // Moving w from source to target grows the spread of leftovers when the target ends below the source.
      if (target === -1 || (free[target] as number) - w > (free[source] as number) + w) continue
      if ((free[target] as number) > (free[source] as number)) continue
      current[source]!.splice(current[source]!.indexOf(type), 1)
      current[target]!.push(type)
      free[source] = (free[source] as number) + w
      free[target] = (free[target] as number) - w
      improved = true
    }
  }
  return current.filter((bin) => bin.length > 0)
}

// ---------------------------------------------------------------------------
// Exact search: can every piece fit in `binCount` bars?
// ---------------------------------------------------------------------------

type ExactResult = { status: 'found'; bins: Bin[] } | { status: 'infeasible' } | { status: 'timeout' }

function capHash(value: number, salt: number): number {
  let h = Math.imul(value ^ salt, 0x9e3779b1)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  return h >>> 0
}

function exactPack(
  weights: readonly number[],
  demands: readonly number[],
  capacity: number,
  binCount: number,
  deadline: number,
  now: () => number,
): ExactResult {
  const pieces = expand(demands) // types in decreasing weight order
  const sizes = pieces.map((type) => weights[type] as number)
  const n = pieces.length
  const suffix = new Float64Array(n + 1)
  for (let i = n - 1; i >= 0; i--) suffix[i] = (suffix[i + 1] as number) + (sizes[i] as number)
  const smallestFrom = new Float64Array(n + 1)
  smallestFrom[n] = Infinity
  for (let i = n - 1; i >= 0; i--) smallestFrom[i] = Math.min(smallestFrom[i + 1] as number, sizes[i] as number)

  const totalSlack = binCount * capacity - (suffix[0] as number)
  if (totalSlack < 0) return { status: 'infeasible' }

  const free = new Int32Array(binCount).fill(capacity)
  const assignment = new Int32Array(n)
  const failed = new Set<string>()
  let hashA = 0
  let hashB = 0
  for (let i = 0; i < binCount; i++) {
    hashA = (hashA + capHash(capacity, 1)) >>> 0
    hashB = (hashB + capHash(capacity, 7)) >>> 0
  }
  let nodes = 0
  let timedOut = false

  function setFree(bin: number, value: number) {
    const old = free[bin] as number
    hashA = (hashA - capHash(old, 1) + capHash(value, 1)) >>> 0
    hashB = (hashB - capHash(old, 7) + capHash(value, 7)) >>> 0
    free[bin] = value
  }

  function search(pos: number, wasted: number): boolean {
    if (pos === n) return true
    if ((++nodes & 1023) === 0 && now() > deadline) {
      timedOut = true
      return false
    }
    const key = `${pos}:${hashA}:${hashB}`
    if (failed.has(key)) return false

    const size = sizes[pos] as number
    // Same type as the previous piece: never place it in a bar with more room than the previous one went to
    // would be unsound with the capacity dedupe below, so symmetry is handled by the state memo instead.
    const tried = new Set<number>()
    const candidates: number[] = []
    for (let b = 0; b < binCount; b++) {
      const room = free[b] as number
      if (room < size || tried.has(room)) continue
      tried.add(room)
      candidates.push(b)
    }
    candidates.sort((a, b) => (free[a] as number) - (free[b] as number))
    const nextSmallest = smallestFrom[pos + 1] as number
    for (const b of candidates) {
      const room = (free[b] as number) - size
      const lost = pos < n - 1 && room < nextSmallest ? room : 0
      if (wasted + lost > totalSlack) continue
      setFree(b, room)
      assignment[pos] = b
      if (search(pos + 1, wasted + lost)) return true
      setFree(b, room + size)
      if (timedOut) return false
    }
    failed.add(key)
    if (failed.size > 2_000_000) failed.clear()
    return false
  }

  const ok = search(0, 0)
  if (timedOut) return { status: 'timeout' }
  if (!ok) return { status: 'infeasible' }
  const bins: Bin[] = Array.from({ length: binCount }, () => [])
  for (let i = 0; i < n; i++) bins[assignment[i] as number]!.push(pieces[i] as number)
  return { status: 'found', bins: bins.filter((bin) => bin.length > 0) }
}


/**
 * Bin completion (Korf): fills one bar at a time. Each bar gets the largest piece left plus one
 * "maximal" set of other pieces (no piece left over would still fit), most-filled sets first.
 * Waste is budgeted against the total slack of `binCount` bars, and failed states are remembered.
 * Much stronger than placing piece by piece when bars must close almost exactly.
 */
function binCompletion(
  weights: readonly number[],
  demands: readonly number[],
  capacity: number,
  binCount: number,
  deadline: number,
  now: () => number,
): ExactResult {
  const m = weights.length
  const remaining = [...demands]
  let total = 0
  weights.forEach((w, t) => (total += w * (demands[t] as number)))
  if (total > binCount * capacity) return { status: 'infeasible' }
  const salts = weights.map((_, t) => capHash(t + 1, 99))
  let hashA = 0
  const failed = new Set<string>()
  const chosen: Bin[] = []
  let nodes = 0
  let timedOut = false
  let truncated = false
  const MAX_COMPLETIONS = 4000

  const take = (type: number, count: number) => {
    remaining[type] = (remaining[type] as number) - count
    hashA = (hashA + Math.imul(salts[type] as number, count)) >>> 0
  }
  const give = (type: number, count: number) => {
    remaining[type] = (remaining[type] as number) + count
    hashA = (hashA - Math.imul(salts[type] as number, count)) >>> 0
  }

  function completions(room: number, slack: number): number[][] {
    const results: Array<{ counts: number[]; sum: number }> = []
    const counts = new Array<number>(m).fill(0)
    let smallestLeft = Infinity
    for (let t = m - 1; t >= 0; t--) if ((remaining[t] as number) > 0) {
      smallestLeft = weights[t] as number
      break
    }
    function walk(type: number, left: number, sum: number) {
      if (results.length >= MAX_COMPLETIONS) {
        truncated = true
        return
      }
      if (type === m) {
        if (left > slack) return
        // maximal: no remaining piece (not already taken to the limit) still fits
        for (let t = m - 1; t >= 0; t--) {
          if ((remaining[t] as number) - (counts[t] as number) > 0 && (weights[t] as number) <= left) return
        }
        results.push({ counts: [...counts], sum })
        return
      }
      const w = weights[type] as number
      const most = Math.min(remaining[type] as number, Math.floor(left / w))
      for (let c = most; c >= 0; c--) {
        counts[type] = c
        walk(type + 1, left - c * w, sum + c * w)
        if (truncated) break
      }
      counts[type] = 0
    }
    if (smallestLeft > room) {
      return room <= slack ? [new Array<number>(m).fill(0)] : []
    }
    walk(0, room, 0)
    results.sort((a, b) => b.sum - a.sum)
    return results.map((r) => r.counts)
  }

  function search(binsLeft: number, slack: number): boolean {
    const first = remaining.findIndex((count) => count > 0)
    if (first === -1) return true
    if (binsLeft === 0) return false
    if ((++nodes & 255) === 0 && now() > deadline) {
      timedOut = true
      return false
    }
    const key = `${binsLeft}:${hashA}`
    if (failed.has(key)) return false

    take(first, 1)
    const room = capacity - (weights[first] as number)
    for (const counts of completions(room, slack)) {
      let used = 0
      counts.forEach((c, t) => {
        if (c > 0) {
          take(t, c)
          used += c * (weights[t] as number)
        }
      })
      const bin: Bin = [first]
      counts.forEach((c, t) => {
        for (let i = 0; i < c; i++) bin.push(t)
      })
      chosen.push(bin)
      if (search(binsLeft - 1, slack - (room - used))) return true
      chosen.pop()
      counts.forEach((c, t) => {
        if (c > 0) give(t, c)
      })
      if (timedOut) break
    }
    give(first, 1)
    if (!timedOut) failed.add(key)
    if (failed.size > 1_000_000) failed.clear()
    return false
  }

  const ok = search(binCount, binCount * capacity - total)
  if (ok) return { status: 'found', bins: chosen.map((bin) => [...bin]) }
  if (timedOut) return { status: 'timeout' }
  return truncated ? { status: 'timeout' } : { status: 'infeasible' }
}

// ---------------------------------------------------------------------------
// Driver
// ---------------------------------------------------------------------------

function spread(bins: readonly Bin[], weights: readonly number[], capacity: number): number {
  let sum = 0
  for (const bin of bins) {
    const left = capacity - binLoad(bin, weights)
    sum += left * left
  }
  return sum
}

export function solveLinear(input: LinearEngineInput): LinearEngineOutput {
  const { weights, demands, capacity, deadline, now } = input
  const pieceCount = demands.reduce((sum, d) => sum + d, 0)
  if (pieceCount === 0) return { bins: [], lowerBound: 0, provenOptimal: true }

  let unit = capacity
  for (const w of weights) unit = gcd(unit, w)
  let bound = lowerBound(weights, demands, capacity)

  let best: Bin[] | null = null
  let bestSpread = -1
  const consider = (bins: Bin[]) => {
    const improved = eliminateBins(bins, weights, capacity)
    const value = spread(improved, weights, capacity)
    if (!best || improved.length < best.length || (improved.length === best.length && value > bestSpread)) {
      best = improved
      bestSpread = value
    }
  }

  consider(firstFitDecreasing(weights, demands, capacity, false))
  consider(firstFitDecreasing(weights, demands, capacity, true))
  consider(patternBuilder(weights, demands, capacity, unit, true))
  if (best!.length > bound) consider(patternBuilder(weights, demands, capacity, unit, false))

  // Column generation: stronger lower bound, and LP-rounded plans (up to 30% of the time).
  if (best!.length > bound) {
    const lp = columnGeneration(weights, demands, capacity, unit, now() + (deadline - now()) * 0.3, now)
    if (lp) {
      bound = Math.max(bound, Math.ceil(lp.value - 1e-6))
      consider(roundLp(lp, weights, demands, capacity, unit))
    }
  }

  // Sequential Value Correction: uses up to 20% of the remaining time.
  const svcDeadline = now() + Math.max(0, (deadline - now()) * 0.2)
  const random = mulberry32(12345)
  const values = weights.map((w) => w)
  for (let iteration = 0; iteration < 200 && best!.length > bound && now() < svcDeadline; iteration++) {
    const remaining = [...demands]
    const bins: Bin[] = []
    let left = pieceCount
    while (left > 0) {
      const counts = valueKnapsack(capacity, weights, values, remaining, unit)
      if (counts.reduce((sum, c) => sum + c, 0) === 0) {
        const first = remaining.findIndex((c) => c > 0)
        counts[first] = 1
      }
      const used = counts.reduce((sum, c, t) => sum + c * (weights[t] as number), 0)
      const bin: Bin = []
      counts.forEach((c, t) => {
        for (let i = 0; i < c; i++) bin.push(t)
        remaining[t] = (remaining[t] as number) - c
        left -= c
      })
      bins.push(bin)
      const factor = capacity / Math.max(used, 1)
      counts.forEach((c, t) => {
        if (c === 0) return
        const target = (weights[t] as number) * factor * (0.9 + 0.2 * random())
        values[t] = 0.7 * (values[t] as number) + 0.3 * target
      })
    }
    consider(bins)
  }

  // Exact search, top-down.
  let provenOptimal = best!.length <= bound
  while (!provenOptimal && now() < deadline) {
    const target = best!.length - 1
    // Bin completion first (half of what is left), then the piece-by-piece search.
    let result = binCompletion(weights, demands, capacity, target, now() + (deadline - now()) / 2, now)
    if (result.status === 'timeout') result = exactPack(weights, demands, capacity, target, deadline, now)
    if (result.status === 'found') {
      best = result.bins
      bestSpread = -1
      if (best.length <= bound) provenOptimal = true
    } else {
      if (result.status === 'infeasible') provenOptimal = true
      break
    }
  }

  const finalBins = concentrateLeftovers(best!, weights, capacity)
  return { bins: finalBins, lowerBound: bound, provenOptimal }
}
