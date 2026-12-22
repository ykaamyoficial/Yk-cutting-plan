export interface ParsedLinearMeasure {
  lengthMm: number
  quantity: number
}

export interface ParsedSheetMeasure {
  widthMm: number
  lengthMm: number
  quantity: number
}

export interface ParseResult<T> {
  measures: T[]
  /** Line numbers (starting at 1) that couldn't be read, so the user can fix them. */
  invalidLines: number[]
}

/** Reads the numbers of one line copied from Excel, Google Sheets or typed by hand: "1200	5", "1200;5", "1200 x 5", "1.200 mm 5 un". */
function numbersInLine(line: string): number[] {
  const matches = line.match(/\d[\d.]*(?:,\d+)?/g) ?? []
  return matches
    .map((raw) => {
      // Brazilian style: "1.200" is twelve hundred, "1.200,5" has a decimal comma.
      const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/\.(?=\d{3}(\D|$))/g, '')
      return Number(normalized)
    })
    .filter((value) => Number.isFinite(value))
}

function splitLines(text: string): string[] {
  return text.split(/\r?\n/)
}

/** One line per measure: length, then quantity (quantity 1 when missing). Header lines and blank lines are skipped. */
export function parseLinearMeasures(text: string): ParseResult<ParsedLinearMeasure> {
  const measures: ParsedLinearMeasure[] = []
  const invalidLines: number[] = []
  splitLines(text).forEach((line, index) => {
    if (line.trim() === '') return
    const numbers = numbersInLine(line)
    if (numbers.length === 0) {
      // A header such as "Comprimento  Quantidade" is fine on the first line.
      if (index > 0) invalidLines.push(index + 1)
      return
    }
    const [length, quantity = 1] = numbers
    if (!Number.isInteger(length) || length! <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      invalidLines.push(index + 1)
      return
    }
    measures.push({ lengthMm: length!, quantity })
  })
  return { measures, invalidLines }
}

/** One line per piece: width, length, then quantity (quantity 1 when missing). */
export function parseSheetMeasures(text: string): ParseResult<ParsedSheetMeasure> {
  const measures: ParsedSheetMeasure[] = []
  const invalidLines: number[] = []
  splitLines(text).forEach((line, index) => {
    if (line.trim() === '') return
    const numbers = numbersInLine(line)
    if (numbers.length === 0) {
      if (index > 0) invalidLines.push(index + 1)
      return
    }
    const [width, length, quantity = 1] = numbers
    if (
      width === undefined ||
      length === undefined ||
      ![width, length, quantity].every((value) => Number.isInteger(value) && value > 0)
    ) {
      invalidLines.push(index + 1)
      return
    }
    measures.push({ widthMm: width, lengthMm: length, quantity })
  })
  return { measures, invalidLines }
}
