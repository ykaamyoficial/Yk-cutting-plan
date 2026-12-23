import { solveLinear } from './engine'

/**
 * Bars of more than one length: other new sizes (as many as needed) and
 * leftovers from the shop (a fixed count each), used before new bars.
 *
 * The plan is scored, in order:
 *   1. the least length of new bars (what has to be bought or opened);
 *   2. the fewest new bars;
 *   3. the least length of leftovers used (bigger pieces stay in stock).
 *
 * Several plans are built and the best is kept. One of them is always the
 * plan with the main length only, so leftovers can never make a plan worse.
 * Every bin holds its pieces with one kerf each (the same rule as the main
 * engine), except a single piece exactly as long as its bar, which takes the
 * bar whole with no cut.
 */

export interface MultiStock {
  /** Index in the caller's stock list. */
  index: number
  lengthMm: number
  /** null: as many as needed. */
  quantity: number | null
  kind: 'new' | 'leftover'
}

export interface MultiBin {
  stock: number
  pieces: number[]
}

export interface MultiStockInput {
  stocks: MultiStock[]
  /** Distinct piece lengths, longest first, with how many are needed. */
  lengths: number[]
  demands: number[]
  kerfMm: number
  deadline: number
  now: () => number
}

export interface MultiStockOutput {
  bins: MultiBin[]
  /** True when the plan with only the main length was kept (nothing better was found). */
  mainOnly: boolean
}

interface Score {
  newLength: number
  newCount: number
  leftoverLength: number
}

function load(pieces: readonly number[], kerf: number): number {
  return pieces.reduce((sum, length) => sum + length + kerf, 0)
}

/** Whether these pieces can be cut from a bar of this length. */
export function fitsBar(pieces: readonly number[], barLength: number, kerf: number): boolean {
  if (pieces.length === 1 && pieces[0] === barLength) return true
  return load(pieces, kerf) <= barLength
}

function score(bins: readonly MultiBin[], stocks: readonly MultiStock[]): Score {
  const s: Score = { newLength: 0, newCount: 0, leftoverLength: 0 }
  for (const bin of bins) {
    const stock = stocks[bin.stock] as MultiStock
    if (stock.kind === 'new') {
      s.newLength += stock.lengthMm
      s.newCount++
    } else s.leftoverLength += stock.lengthMm
  }
  return s
}

function better(a: Score, b: Score): boolean {
  if (a.newLength !== b.newLength) return a.newLength < b.newLength
  if (a.newCount !== b.newCount) return a.newCount < b.newCount
  return a.leftoverLength < b.leftoverLength
}

/**
 * Picks pieces (by type, within `available`) whose kerf-loaded total comes
 * closest to `room` without passing it. Bounded subset sum by dynamic programming.
 */
function fillRoom(
  room: number,
  lengths: readonly number[],
  available: readonly number[],
  kerf: number,
  typeOrder?: readonly number[],
): number[] {
  const weights: number[] = []
  const types: number[] = []
  for (const t of typeOrder ?? lengths.map((_, i) => i)) {
    const w = (lengths[t] as number) + kerf
    const count = Math.min(available[t] as number, Math.floor(room / w))
    for (let k = 0; k < count; k++) {
      weights.push(w)
      types.push(t)
    }
  }
  const reachedBy = new Int32Array(room + 1).fill(-1)
  const reached = new Uint8Array(room + 1)
  reached[0] = 1
  let best = 0
  for (let i = 0; i < weights.length; i++) {
    const w = weights[i] as number
    for (let s = room; s >= w; s--) {
      if (!reached[s] && reached[s - w]) {
        reached[s] = 1
        reachedBy[s] = i
        if (s > best) best = s
      }
    }
    if (best === room) break
  }
  const picked: number[] = []
  let s = best
  while (s > 0) {
    const i = reachedBy[s] as number
    picked.push(types[i] as number)
    s -= weights[i] as number
  }
  return picked
}

/** Solves the given demand on one unlimited stock length with the main engine. */
function solveOnLength(
  stockIndex: number,
  barLength: number,
  lengths: readonly number[],
  demands: readonly number[],
  kerf: number,
  deadline: number,
  now: () => number,
): MultiBin[] {
  const bins: MultiBin[] = []
  const regularDemands = demands.slice()
  // A piece exactly as long as the bar takes the bar whole.
  lengths.forEach((length, t) => {
    if (length === barLength) {
      for (let k = 0; k < (demands[t] as number); k++) bins.push({ stock: stockIndex, pieces: [length] })
      regularDemands[t] = 0
    }
  })
  if (regularDemands.some((d) => d > 0)) {
    const solution = solveLinear({
      weights: lengths.map((length) => length + kerf),
      demands: regularDemands,
      capacity: barLength,
      deadline,
      now,
    })
    for (const bin of solution.bins) bins.push({ stock: stockIndex, pieces: bin.map((t) => lengths[t] as number) })
  }
  return bins
}

/** Expands stocks with a count into single units (capped so a huge count can't stall the search). */
function leftoverUnits(stocks: readonly MultiStock[]): number[] {
  const units: number[] = []
  for (const stock of stocks) {
    if (stock.kind !== 'leftover') continue
    const count = Math.min(stock.quantity ?? 0, 500)
    for (let k = 0; k < count; k++) units.push(stock.index)
  }
  return units
}

/** Moves each new bar onto the smallest stock that still holds its pieces, using up leftovers first. */
function shrinkBins(bins: MultiBin[], stocks: readonly MultiStock[], kerf: number): MultiBin[] {
  const leftoverLeft = new Map<number, number>()
  for (const s of stocks) if (s.kind === 'leftover') leftoverLeft.set(s.index, s.quantity ?? 0)
  for (const bin of bins) {
    const stock = stocks[bin.stock] as MultiStock
    if (stock.kind === 'leftover') leftoverLeft.set(bin.stock, (leftoverLeft.get(bin.stock) ?? 0) - 1)
  }
  // Longest new bars first: they free the most new length when a leftover takes their pieces.
  const order = bins
    .map((bin, i) => ({ i, length: (stocks[bin.stock] as MultiStock).lengthMm, load: load(bin.pieces, kerf) }))
    .filter(({ i }) => (stocks[(bins[i] as MultiBin).stock] as MultiStock).kind === 'new')
    .sort((a, b) => b.length - a.length || a.load - b.load)
  const out = bins.map((bin) => ({ stock: bin.stock, pieces: bin.pieces.slice() }))
  for (const { i } of order) {
    const bin = out[i] as MultiBin
    const current = stocks[bin.stock] as MultiStock
    let best: MultiStock | null = null
    for (const s of stocks) {
      if (s.kind === 'leftover' && (leftoverLeft.get(s.index) ?? 0) <= 0) continue
      if (!fitsBar(bin.pieces, s.lengthMm, kerf)) continue
      // A leftover replaces the new bar outright; a new size must be shorter to help.
      if (s.kind === 'new' && s.lengthMm >= current.lengthMm) continue
      if (!best) best = s
      else if (s.kind === 'leftover' && best.kind === 'new') best = s
      else if (s.kind === best.kind && s.lengthMm < best.lengthMm) best = s
    }
    if (best) {
      bin.stock = best.index
      if (best.kind === 'leftover') leftoverLeft.set(best.index, (leftoverLeft.get(best.index) ?? 0) - 1)
    }
  }
  return out
}

/**
 * Frees leftovers that don't save new material: puts their pieces into the
 * spare room of new bars when they fit, so the leftover stays in stock.
 */
function releaseLeftovers(bins: MultiBin[], stocks: readonly MultiStock[], kerf: number): MultiBin[] {
  const out = bins.map((bin) => ({ stock: bin.stock, pieces: bin.pieces.slice() }))
  const leftoverBins = out
    .map((bin, i) => ({ bin, i }))
    .filter(({ bin }) => (stocks[bin.stock] as MultiStock).kind === 'leftover')
    .sort((a, b) => load(a.bin.pieces, kerf) - load(b.bin.pieces, kerf))
  const removed = new Set<number>()
  for (const { bin, i } of leftoverBins) {
    const trial = out.map((b) => b.pieces.slice())
    let ok = true
    for (const piece of [...bin.pieces].sort((a, b) => b - a)) {
      let placed = false
      for (let j = 0; j < out.length; j++) {
        if (j === i || removed.has(j)) continue
        const target = out[j] as MultiBin
        if ((stocks[target.stock] as MultiStock).kind !== 'new') continue
        const room = (stocks[target.stock] as MultiStock).lengthMm
        const next = [...(trial[j] as number[]), piece]
        if (load(next, kerf) <= room) {
          trial[j] = next
          placed = true
          break
        }
      }
      if (!placed) {
        ok = false
        break
      }
    }
    if (ok) {
      trial.forEach((pieces, j) => ((out[j] as MultiBin).pieces = pieces))
      ;(out[i] as MultiBin).pieces = []
      removed.add(i)
    }
  }
  return out.filter((bin) => bin.pieces.length > 0)
}

/**
 * Pools the pieces of the emptiest new bars (2 to 4 of them) and cuts that pool
 * again on each new length, shrunk onto shorter sizes and leftovers. Keeps the
 * change only when it needs less new length.
 */
function improveTail(bins: MultiBin[], input: MultiStockInput, deadline: number): MultiBin[] {
  const { stocks, lengths, kerfMm, now } = input
  let current = bins
  for (const size of [2, 3, 4, Infinity]) {
    if (now() > deadline) break
    const newBins = current
      .map((bin, i) => ({ i, bin, free: (stocks[bin.stock] as MultiStock).lengthMm - load(bin.pieces, kerfMm) }))
      .filter(({ bin }) => (stocks[bin.stock] as MultiStock).kind === 'new')
      .sort((a, b) => b.free - a.free)
      .slice(0, size)
    if (newBins.length < 2) break
    const pool = new Map<number, number>()
    for (const { bin } of newBins) for (const piece of bin.pieces) pool.set(piece, (pool.get(piece) ?? 0) + 1)
    const demands = lengths.map((length) => pool.get(length) ?? 0)
    const kept = current.filter((_, i) => !newBins.some((n) => n.i === i))
    const before = score(current, stocks)
    for (const stock of stocks) {
      if (stock.kind !== 'new' || now() > deadline) continue
      if (lengths.some((length, t) => (demands[t] as number) > 0 && length > stock.lengthMm)) continue
      const redone = solveOnLength(stock.index, stock.lengthMm, lengths, demands, kerfMm, Math.min(deadline, now() + 60), now)
      const trial = shrinkBins([...kept, ...redone], stocks, kerfMm)
      if (better(score(trial, stocks), before)) current = trial
    }
    // Fill one or two shorter new bars as tightly as possible from the pool, then cut the rest on each longer length.
    for (const small of stocks) {
      if (small.kind !== 'new' || now() > deadline) continue
      for (const count of [1, 2]) {
        const rest = demands.slice()
        const filled: MultiBin[] = []
        for (let k = 0; k < count; k++) {
          const picked = fillRoom(small.lengthMm, lengths, rest, kerfMm)
          if (picked.length === 0) break
          for (const t of picked) rest[t] = (rest[t] as number) - 1
          filled.push({ stock: small.index, pieces: picked.map((t) => lengths[t] as number) })
        }
        if (filled.length < count) break
        for (const big of stocks) {
          if (big.kind !== 'new' || big.lengthMm <= small.lengthMm || now() > deadline) continue
          if (lengths.some((length, t) => (rest[t] as number) > 0 && length > big.lengthMm)) continue
          const redone = rest.some((d) => d > 0)
            ? solveOnLength(big.index, big.lengthMm, lengths, rest, kerfMm, Math.min(deadline, now() + 60), now)
            : []
          const trial = shrinkBins([...kept, ...filled, ...redone], stocks, kerfMm)
          if (better(score(trial, stocks), score(current, stocks))) current = trial
        }
      }
    }
  }
  return current
}

/** Fills leftovers first (in the given order), then cuts the rest from new bars. */
function leftoversFirst(
  units: readonly number[],
  input: MultiStockInput,
  newStock: MultiStock,
  deadline: number,
  typeOrder?: readonly number[],
  /** Put the longest piece that fits first, then fill the rest: keeps long pieces out of new bars. */
  longestFirst = false,
): MultiBin[] {
  const { stocks, lengths, kerfMm } = input
  const remaining = input.demands.slice()
  const bins: MultiBin[] = []
  for (const unit of units) {
    const stock = stocks[unit] as MultiStock
    // A piece exactly as long as the leftover takes it whole.
    const exact = lengths.findIndex((length, t) => length === stock.lengthMm && (remaining[t] as number) > 0)
    if (exact >= 0) {
      remaining[exact] = (remaining[exact] as number) - 1
      bins.push({ stock: unit, pieces: [lengths[exact] as number] })
      continue
    }
    const first = longestFirst ? lengths.findIndex((length, t) => (remaining[t] as number) > 0 && length + kerfMm <= stock.lengthMm) : -1
    const available = remaining.slice()
    if (first >= 0) available[first] = (available[first] as number) - 1
    const room = first >= 0 ? stock.lengthMm - (lengths[first] as number) - kerfMm : stock.lengthMm
    const picked = fillRoom(room, lengths, available, kerfMm, typeOrder)
    if (first >= 0) picked.push(first)
    if (picked.length === 0) continue
    for (const t of picked) remaining[t] = (remaining[t] as number) - 1
    bins.push({ stock: unit, pieces: picked.map((t) => lengths[t] as number) })
  }
  if (remaining.some((d) => d > 0)) {
    bins.push(...solveOnLength(newStock.index, newStock.lengthMm, lengths, remaining, kerfMm, deadline, input.now))
  }
  return bins
}

export function solveMultiStock(input: MultiStockInput): MultiStockOutput {
  const { stocks, lengths, demands, kerfMm, now } = input
  const newStocks = stocks.filter((s) => s.kind === 'new')
  const main = newStocks[0] as MultiStock
  const longestPiece = Math.max(...lengths.filter((_, t) => (demands[t] as number) > 0))
  const usableNew = newStocks.filter((s) => s.lengthMm >= longestPiece)
  const start = now()
  const total = Math.max(50, input.deadline - start)
  const slice = (share: number) => Math.min(input.deadline, now() + total * share)

  const candidates: Array<{ bins: MultiBin[]; mainOnly: boolean }> = []

  // 1. The plan with only the main length: the one to beat.
  const mainBins = solveOnLength(main.index, main.lengthMm, lengths, demands, kerfMm, slice(0.35), now)
  candidates.push({ bins: mainBins, mainOnly: true })
  candidates.push({ bins: shrinkBins(mainBins, stocks, kerfMm), mainOnly: false })

  // 2. Each other new length alone, then shrunk onto shorter sizes and leftovers.
  for (const stock of usableNew) {
    if (stock === main) continue
    const bins = solveOnLength(stock.index, stock.lengthMm, lengths, demands, kerfMm, slice(0.15), now)
    candidates.push({ bins: shrinkBins(bins, stocks, kerfMm), mainOnly: false })
  }

  // 3. Leftovers filled first (longest first, then shortest first), the rest on each new length.
  const units = leftoverUnits(stocks)
  if (units.length > 0) {
    const byLength = (a: number, b: number) => (stocks[a] as MultiStock).lengthMm - (stocks[b] as MultiStock).lengthMm
    const orders = [[...units].sort((a, b) => byLength(b, a)), [...units].sort(byLength)]
    for (const order of orders) {
      for (const stock of usableNew) {
        if (now() > input.deadline) break
        for (const longest of [false, true]) {
          const bins = leftoversFirst(order, input, stock, slice(0.05), undefined, longest)
          candidates.push({ bins: shrinkBins(bins, stocks, kerfMm), mainOnly: false })
        }
      }
    }
  }

  let best = candidates[0] as { bins: MultiBin[]; mainOnly: boolean }
  let bestScore = score(best.bins, stocks)
  const consider = (bins: MultiBin[]) => {
    const s = score(bins, stocks)
    if (better(s, bestScore)) {
      best = { bins, mainOnly: false }
      bestScore = s
    }
  }
  const tailDeadline = Math.max(input.deadline, now() + 200)
  for (const candidate of candidates.slice(1)) {
    consider(candidate.bins)
    const released = releaseLeftovers(candidate.bins, stocks, kerfMm)
    consider(released)
    consider(improveTail(released, input, tailDeadline))
  }

  // 4. Random restarts of the leftover choice (seeded, so the same order gives the same plan):
  //    which pieces go into the leftovers decides how well the rest packs into new bars.
  if (units.length > 0) {
    const random = seeded(lengths.length * 7919 + units.length)
    const restartDeadline = Math.max(input.deadline, now() + 150)
    const lowest = lowestNewLength(input)
    for (let round = 0; round < 400 && now() < restartDeadline; round++) {
      if (bestScore.newLength <= lowest) break
      const order = shuffle(units, random).filter(() => random() > 0.12)
      const typeOrder = shuffle(lengths.map((_, i) => i), random)
      const stock = usableNew[Math.floor(random() * usableNew.length)] as MultiStock
      const longest = random() < 0.5
      const bins = shrinkBins(leftoversFirst(order, input, stock, Math.min(restartDeadline, now() + 120), typeOrder, longest), stocks, kerfMm)
      consider(bins)
      if (round % 4 === 0) consider(improveTail(releaseLeftovers(bins, stocks, kerfMm), input, Math.min(restartDeadline, now() + 60)))
    }
  }
  return { bins: best.bins, mainOnly: best.mainOnly }
}

function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const tmp = out[i] as T
    out[i] = out[j] as T
    out[j] = tmp
  }
  return out
}

/**
 * A floor for the new length: what the leftovers can't hold, rounded up to the
 * shortest new length. Stops the restarts once a plan reaches it.
 */
function lowestNewLength(input: MultiStockInput): number {
  const { stocks, lengths, demands, kerfMm } = input
  const total = lengths.reduce((sum, length, t) => sum + (length + kerfMm) * (demands[t] as number), 0)
  const leftoverRoom = stocks.reduce((sum, s) => sum + (s.kind === 'leftover' ? s.lengthMm * Math.min(s.quantity ?? 0, 500) : 0), 0)
  const need = Math.max(0, total - leftoverRoom)
  const shortest = Math.min(...stocks.filter((s) => s.kind === 'new').map((s) => s.lengthMm))
  return need === 0 ? 0 : Math.ceil(need / shortest) * shortest
}
