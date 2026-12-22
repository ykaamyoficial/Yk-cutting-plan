import { describe, expect, it } from 'vitest'
import { parseLinearMeasures, parseSheetMeasures } from '../premium/parseMeasures'

describe('parseLinearMeasures', () => {
  it('reads tab-separated columns copied from Excel', () => {
    expect(parseLinearMeasures('1200\t5\n850\t3').measures).toEqual([
      { lengthMm: 1200, quantity: 5 },
      { lengthMm: 850, quantity: 3 },
    ])
  })

  it('accepts other separators, a header and Brazilian thousands', () => {
    const result = parseLinearMeasures('Comprimento;Quantidade\n1.200;2\n430 x 12\n\n900 mm 1 un')
    expect(result.measures).toEqual([
      { lengthMm: 1200, quantity: 2 },
      { lengthMm: 430, quantity: 12 },
      { lengthMm: 900, quantity: 1 },
    ])
    expect(result.invalidLines).toEqual([])
  })

  it('uses quantity 1 when only the length is given', () => {
    expect(parseLinearMeasures('750').measures).toEqual([{ lengthMm: 750, quantity: 1 }])
  })

  it('reports lines it cannot use', () => {
    const result = parseLinearMeasures('1200\t2\nabc\n12,5\t1')
    expect(result.measures).toHaveLength(1)
    expect(result.invalidLines).toEqual([2, 3])
  })
})

describe('parseSheetMeasures', () => {
  it('reads width, length and quantity', () => {
    expect(parseSheetMeasures('600\t400\t2\n1200;300').measures).toEqual([
      { widthMm: 600, lengthMm: 400, quantity: 2 },
      { widthMm: 1200, lengthMm: 300, quantity: 1 },
    ])
  })

  it('rejects a line with only one size', () => {
    expect(parseSheetMeasures('600').invalidLines).toEqual([1])
  })
})
