import { readFileSync, writeFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { it } from 'vitest'
import { optimizeSheetCut } from '../src/domain/sheet-cutting/optimizeSheetCut'
import { SheetLayoutView } from '../src/features/sheet-cutting/SheetLayoutView'
import { buildColorMapByKey } from '../src/shared/pieceColors'

// Renders sheet drawings to SVG files with the CSS variables resolved, for looking at them as images.
const vars: Record<string, string> = {}
for (const block of readFileSync('src/styles/tokens.css', 'utf8').matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[block[1]!] = block[2]!.trim()
if (process.env.THEME === 'dark') {
  const css = readFileSync('src/styles/site.css', 'utf8')
  const dark = css.slice(css.indexOf(":root[data-app-theme='dark'] {"), css.indexOf('}', css.indexOf(":root[data-app-theme='dark'] {")))
  for (const block of dark.matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[block[1]!] = block[2]!.trim()
}
const classCss = readFileSync('src/styles/components.css', 'utf8')
const resolve = (text: string) => text.replace(/var\((--[\w-]+)\)/g, (_, name) => vars[name] ?? '#f0f')
const svgRules = [...classCss.matchAll(/\.(sheet-layout-view__[\w-]+)\s*\{([^}]*)\}/g)].map((m) => `.${m[1]}{${resolve(m[2]!)}}`).join('\n')

it('renders', () => {
  const cases = JSON.parse(readFileSync(process.env.CASES!, 'utf8')) as any[]
  for (const name of process.env.NAMES!.split(',')) {
    const c = cases.find((x) => x.name === name)
    const out = optimizeSheetCut({ sheetWidthMm: c.sheet[0], sheetHeightMm: c.sheet[1], kerfMm: c.kerf, edgeMarginMm: Number(process.env.MARGIN ?? 0), timeLimitMs: 300,
      items: c.items.map(([w, h, q]: number[], i: number) => ({ id: `m${i}`, widthMm: w, heightMm: h, quantity: q, allowRotation: c.rotation })) })
    const colorMap = buildColorMapByKey(out.items, (item) => item.itemId)
    out.sheets.slice(0, Number(process.env.SHEETS ?? 2)).forEach((sheet, index) => {
      let svg = renderToStaticMarkup(createElement(SheetLayoutView, { sheetWidthMm: c.sheet[0], sheetHeightMm: c.sheet[1], kerfMm: c.kerf,
        placements: sheet.placements, colorMap, ariaLabel: "x", animate: false, edgeMarginMm: out.edgeMarginMm, utilizationPercentage: sheet.utilizationPercentage } as any))
      svg = resolve(svg).replace(/^<svg/, `<svg xmlns="http://www.w3.org/2000/svg" width="${process.env.PX ?? 360}" height="${Math.round((Number(process.env.PX ?? 360) * c.sheet[1]) / c.sheet[0])}"`)
      svg = svg.replace(/>/, `><style>${svgRules} text{font-family:DejaVu Sans,sans-serif}</style>`)
      writeFileSync(`/home/user/render/${name}-${index + 1}.svg`, svg)
    })
  }
})
