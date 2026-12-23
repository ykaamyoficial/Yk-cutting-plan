import { readFileSync, writeFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { it } from 'vitest'
import { optimizeSheetCut } from '../src/domain/sheet-cutting/optimizeSheetCut'
import { SheetLayoutView } from '../src/features/sheet-cutting/SheetLayoutView'
import { buildColorMapByKey } from '../src/shared/pieceColors'
import { planLabels } from '../src/features/sheet-cutting/sheetLabels'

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
    const out = optimizeSheetCut({ sheetWidthMm: c.sheet[0], sheetHeightMm: c.sheet[1], kerfMm: c.kerf, edgeMarginMm: Number(process.env.MARGIN ?? c.edgeMargin ?? 0), timeLimitMs: 300,
      items: c.items.map(([w, h, q]: number[], i: number) => ({ id: `m${i}`, widthMm: w, heightMm: h, quantity: q, allowRotation: c.rotation })) })
    const colorMap = buildColorMapByKey(out.items, (item) => item.itemId)
    out.sheets.slice(0, Number(process.env.SHEETS ?? 2)).forEach((sheet, index) => {
      let svg = renderToStaticMarkup(createElement(SheetLayoutView, { sheetWidthMm: c.sheet[0], sheetHeightMm: c.sheet[1], kerfMm: c.kerf,
        placements: sheet.placements, colorMap, ariaLabel: "x", animate: false, edgeMarginMm: out.edgeMarginMm, utilizationPercentage: sheet.utilizationPercentage } as any))
      svg = resolve(svg.slice(0, svg.indexOf('</svg>') + 6))
      const px = Number(process.env.PX ?? 360)
      const drawH = Math.round((px * c.sheet[1]) / c.sheet[0])
      const { numbered } = planLabels(sheet.placements, c.sheet[0], c.sheet[1])
      const rows = numbered.map((n, i) => {
        const y = drawH + 12 + i * 26
        return `<rect x="4" y="${y}" width="22" height="22" rx="5" fill="${resolve(colorMap.get(n.itemId)!)}"/><text x="15" y="${y + 16}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${n.number}</text><text x="34" y="${y + 16}" font-size="13">${n.measure} mm</text>`
      }).join('')
      svg = svg.replace(/^<svg/, `<svg width="${px}" height="${drawH}"`)
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${drawH + 16 + numbered.length * 26}"><style>${svgRules} text{font-family:DejaVu Sans,sans-serif}</style>${svg}${rows}</svg>`
      writeFileSync(`/home/user/render/${name}-${index + 1}.svg`, svg)
    })
  }
})
