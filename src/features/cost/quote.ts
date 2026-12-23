import type { CuttingOrder } from '../../domain/cutting/types'
import type { SheetCuttingOrder } from '../../domain/sheet-cutting/types'
import { formatMetres } from '../sheet-cutting/sheetItemInfo'
import { formatMoney, linearPlanCost, sheetPlanCost, type PlanCost } from './planCost'

/** What the person types for a quote. Kept on the device for the next one. */
export interface QuoteDetails {
  clientName: string
  /** Labour, in reais, added as its own line. */
  laborCost: number | null
  /** Added to material, tape and other costs, in percent. Never shown to the client. */
  markupPercent: number | null
  validityDays: number | null
  notes: string
}

export const QUOTE_STORAGE_KEY = 'plano-de-corte:v1:quote'
export const DEFAULT_QUOTE: QuoteDetails = { clientName: '', laborCost: null, markupPercent: null, validityDays: 7, notes: '' }

export function readQuoteDetails(): QuoteDetails {
  try {
    const stored = JSON.parse(localStorage.getItem(QUOTE_STORAGE_KEY) ?? 'null') as Partial<QuoteDetails> | null
    if (!stored || typeof stored !== 'object') return DEFAULT_QUOTE
    const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null)
    return {
      clientName: typeof stored.clientName === 'string' ? stored.clientName.slice(0, 120) : '',
      laborCost: num(stored.laborCost),
      markupPercent: num(stored.markupPercent),
      validityDays: num(stored.validityDays) ?? 7,
      notes: typeof stored.notes === 'string' ? stored.notes.slice(0, 600) : '',
    }
  } catch {
    return DEFAULT_QUOTE
  }
}

export function saveQuoteDetails(details: QuoteDetails): void {
  try {
    localStorage.setItem(QUOTE_STORAGE_KEY, JSON.stringify(details))
  } catch {
    /* storage full or blocked: the quote still works now */
  }
}

export interface QuoteLine {
  description: string
  quantity: string
  unitPrice: number | null
  total: number
}

export interface Quote {
  lines: QuoteLine[]
  total: number
  /** Plans calculated but without any price: left out of the quote. */
  plansWithoutPrice: string[]
}

const round2 = (value: number) => Math.round(value * 100) / 100

function linesFor(material: string, cost: PlanCost, factor: number, unit: 'chapa' | 'barra'): QuoteLine[] {
  const lines: QuoteLine[] = cost.stock.map((stock) => ({
    description: `${material}, ${stock.label.replace(/^(Chapa|Barra) /, `${unit} `)}`,
    quantity: `${stock.quantity} ${stock.quantity === 1 ? unit : `${unit}s`}`,
    unitPrice: round2(stock.unitPrice * factor),
    total: round2(stock.quantity * round2(stock.unitPrice * factor)),
  }))
  if (cost.tapeTotal > 0) {
    lines.push({ description: `Fita de borda para ${material}`, quantity: formatMetres(cost.tapeMetres), unitPrice: null, total: round2(cost.tapeTotal * factor) })
  }
  if (cost.otherTotal > 0) {
    lines.push({ description: `Corte e serviços, ${material}`, quantity: '1', unitPrice: null, total: round2(cost.otherTotal * factor) })
  }
  return lines
}

export function buildQuote(kind: 'sheet' | 'linear', order: SheetCuttingOrder | CuttingOrder, details: QuoteDetails): Quote {
  const factor = 1 + (details.markupPercent ?? 0) / 100
  const lines: QuoteLine[] = []
  const plansWithoutPrice: string[] = []
  for (const plan of order.plans) {
    if (plan.calculationStatus !== 'calculated' || !plan.result) continue
    const material = plan.materialName.trim() || (kind === 'sheet' ? 'Chapa' : 'Barra')
    const cost = kind === 'sheet' ? sheetPlanCost(plan as SheetCuttingOrder['plans'][number]) : linearPlanCost(plan as CuttingOrder['plans'][number])
    if (!cost) {
      plansWithoutPrice.push(material)
      continue
    }
    lines.push(...linesFor(material, cost, factor, kind === 'sheet' ? 'chapa' : 'barra'))
  }
  if ((details.laborCost ?? 0) > 0) {
    lines.push({ description: 'Mão de obra', quantity: '1', unitPrice: null, total: round2(details.laborCost ?? 0) })
  }
  return { lines, total: round2(lines.reduce((sum, line) => sum + line.total, 0)), plansWithoutPrice }
}

/** The quote as a WhatsApp message. */
export function quoteText(quote: Quote, details: QuoteDetails, company: { name: string; phone: string }, today: Date): string {
  const out: string[] = []
  if (company.name.trim()) out.push(`*${company.name.trim()}*`)
  out.push(`*Orçamento*${details.clientName.trim() ? ` para ${details.clientName.trim()}` : ''}`)
  out.push(today.toLocaleDateString('pt-BR'))
  out.push('')
  for (const line of quote.lines) out.push(`- ${line.description}: ${line.quantity !== '1' ? `${line.quantity}, ` : ''}${formatMoney(line.total)}`)
  out.push('')
  out.push(`*Total: ${formatMoney(quote.total)}*`)
  if (details.validityDays) out.push(`Válido por ${details.validityDays} ${details.validityDays === 1 ? 'dia' : 'dias'}.`)
  if (details.notes.trim()) {
    out.push('')
    out.push(details.notes.trim())
  }
  if (company.phone.trim()) {
    out.push('')
    out.push(company.phone.trim())
  }
  return out.join('\n')
}
