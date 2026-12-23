import type { CuttingOrder } from '../../domain/cutting/types'
import { edgesCode, hasEdges } from '../../domain/sheet-cutting/edgeBanding'
import type { SheetCuttingOrder } from '../../domain/sheet-cutting/types'
import { formatMetres, tapeTotals } from '../sheet-cutting/sheetItemInfo'

/** What to buy for one material: whole sheets or bars, and the pieces to cut from them. */
export interface ShopMaterial {
  material: string
  /** "chapa" or "barra". */
  unit: 'chapa' | 'barra'
  /** One line per stock size to buy (width only for sheets), with how many. */
  stock: { widthMm?: number; lengthMm: number; quantity: number }[]
  /** Leftovers of the shop used by the plan, which don't need buying. */
  leftoversUsed: number
  pieces: ShopPiece[]
  /** Edge tape for this material, in metres with 5 cm more per side (sheets only). */
  tapeMetres?: number
  tapeThicknessMm?: number
}

export interface ShopPiece {
  name: string
  /** Finished size: "350 × 650" for sheets (width × length), "1200" for bars. */
  widthMm?: number
  lengthMm: number
  quantity: number
  /** "2C 1L" or "". */
  tape: string
  grain: boolean
}

export interface ShopList {
  orderName: string
  kind: 'sheet' | 'linear'
  materials: ShopMaterial[]
}

const fmt = (mm: number) => mm.toLocaleString('pt-BR')

function countBy<T>(values: T[], key: (value: T) => string): { key: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(key(value), (counts.get(key(value)) ?? 0) + 1)
  return [...counts].map(([k, count]) => ({ key: k, count }))
}

export function sheetShopList(order: SheetCuttingOrder): ShopList {
  const materials: ShopMaterial[] = []
  for (const plan of order.plans) {
    const result = plan.calculationStatus === 'calculated' ? plan.result : null
    if (!result || !plan.sheetWidthMm || !plan.sheetLengthMm) continue
    const newSheets = result.sheets.filter((sheet) => sheet.stockKind !== 'leftover')
    const stock = countBy(newSheets, (sheet) => `${sheet.stockWidthMm ?? plan.sheetWidthMm}x${sheet.stockHeightMm ?? plan.sheetLengthMm}`).map(({ key, count }) => {
      const [w, l] = key.split('x').map(Number)
      return { widthMm: w, lengthMm: l ?? 0, quantity: count }
    })
    const tape = tapeTotals(result.items)
    materials.push({
      material: plan.materialName.trim() || 'Chapa',
      unit: 'chapa',
      stock,
      leftoversUsed: result.sheets.length - newSheets.length,
      pieces: result.items.map((item) => ({
        name: item.name ?? '',
        widthMm: item.finishedWidthMm ?? item.widthMm,
        lengthMm: item.finishedHeightMm ?? item.heightMm,
        quantity: item.requestedQuantity,
        tape: hasEdges(item.edges) ? edgesCode(item.edges) : '',
        grain: !!item.grain,
      })),
      tapeMetres: tape.metres > 0 ? tape.withTrimMetres : undefined,
      tapeThicknessMm: tape.metres > 0 && plan.edgeTapeMm ? plan.edgeTapeMm : undefined,
    })
  }
  return { orderName: order.name, kind: 'sheet', materials }
}

export function linearShopList(order: CuttingOrder): ShopList {
  const materials: ShopMaterial[] = []
  for (const plan of order.plans) {
    const result = plan.calculationStatus === 'calculated' ? plan.result : null
    if (!result) continue
    const newBars = result.bars.filter((bar) => bar.stockKind !== 'leftover')
    const stock = countBy(newBars, (bar) => String(bar.stockLengthMm ?? result.stockLengthMm)).map(({ key, count }) => ({ lengthMm: Number(key), quantity: count }))
    const pieces = new Map<string, ShopPiece>()
    for (const bar of result.bars) {
      for (const piece of bar.pieces) {
        const key = `${piece.lengthMm}|${piece.name ?? ''}`
        const current = pieces.get(key)
        if (current) current.quantity += 1
        else pieces.set(key, { name: piece.name ?? '', lengthMm: piece.lengthMm, quantity: 1, tape: '', grain: false })
      }
    }
    materials.push({
      material: plan.materialName.trim() || 'Barra',
      unit: 'barra',
      stock,
      leftoversUsed: result.bars.length - newBars.length,
      pieces: [...pieces.values()].sort((a, b) => b.lengthMm - a.lengthMm),
    })
  }
  return { orderName: order.name, kind: 'linear', materials }
}

function pieceSize(piece: { widthMm?: number; lengthMm: number }): string {
  return piece.widthMm !== undefined ? `${fmt(piece.widthMm)} × ${fmt(piece.lengthMm)}` : fmt(piece.lengthMm)
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/** Message for WhatsApp: *bold* titles, one line per piece, sizes in mm. */
export function shopListText(list: ShopList, options: { pieces: boolean }): string {
  const lines: string[] = []
  lines.push(`*Pedido${list.orderName.trim() ? `: ${list.orderName.trim()}` : ''}*`)
  for (const material of list.materials) {
    lines.push('')
    lines.push(`*${material.material}*`)
    for (const stock of material.stock) {
      lines.push(`- ${plural(stock.quantity, material.unit, `${material.unit}s`)} de ${pieceSize(stock)} mm`)
    }
    if (material.tapeMetres) {
      lines.push(`- Fita de borda${material.tapeThicknessMm ? ` ${material.tapeThicknessMm.toLocaleString('pt-BR')} mm` : ''}: ${formatMetres(material.tapeMetres)} (já com 5 cm a mais por lado)`)
    }
    if (options.pieces && material.pieces.length > 0) {
      lines.push(material.unit === 'chapa' ? 'Peças (largura × comprimento, mm):' : 'Peças (comprimento, mm):')
      for (const piece of material.pieces) {
        const extras = [piece.name, piece.tape ? `fita ${piece.tape}` : '', piece.grain ? 'veio no comprimento' : ''].filter(Boolean)
        lines.push(`${piece.quantity} × ${pieceSize(piece)}${extras.length ? ` · ${extras.join(' · ')}` : ''}`)
      }
    }
  }
  const hasTape = list.materials.some((material) => material.pieces.some((piece) => piece.tape))
  if (options.pieces && hasTape) {
    lines.push('')
    lines.push('Fita: C = lados do comprimento, L = lados da largura.')
  }
  return lines.join('\n')
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * Spreadsheet as CSV for Excel in Brazil: ";" between columns and a BOM so accents open right.
 * One row per thing to buy, then one per piece.
 */
export function shopListCsv(list: ShopList): string {
  const rows: (string | number)[][] = [['Material', 'Tipo', 'Nome', 'Largura (mm)', 'Comprimento (mm)', 'Quantidade', 'Fita', 'Veio']]
  for (const material of list.materials) {
    for (const stock of material.stock) {
      rows.push([material.material, material.unit === 'chapa' ? 'Chapa inteira' : 'Barra inteira', '', stock.widthMm ?? '', stock.lengthMm, stock.quantity, '', ''])
    }
    if (material.tapeMetres) {
      rows.push([
        material.material,
        `Fita de borda (metros)${material.tapeThicknessMm ? ` ${material.tapeThicknessMm.toLocaleString('pt-BR')} mm` : ''}`,
        '',
        '',
        '',
        material.tapeMetres.toLocaleString('pt-BR', { maximumFractionDigits: 1 }),
        '',
        '',
      ])
    }
    for (const piece of material.pieces) {
      rows.push([material.material, 'Peça', piece.name, piece.widthMm ?? '', piece.lengthMm, piece.quantity, piece.tape, piece.grain ? 'sim' : ''])
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n'
}

export function shopListFileName(list: ShopList): string {
  const base = list.orderName.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `lista-${base || (list.kind === 'sheet' ? 'chapas' : 'barras')}.csv`
}
