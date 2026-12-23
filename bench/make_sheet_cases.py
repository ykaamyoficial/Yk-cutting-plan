import json, random
rnd = random.Random(31)
cases = []
def sheet(name, W, H, kerf, items, rotation, note, optimum=None):
    d = {}
    for w, h, q in items:
        key = (w, h); d[key] = d.get(key, 0) + q
    c = {'kind': 'sheet', 'name': name, 'sheet': [W, H], 'kerf': kerf,
         'items': [[w, h, q] for (w, h), q in d.items()], 'rotation': rotation, 'note': note}
    if optimum: c['optimum'] = optimum
    cases.append(c)

def split(rect, depth, kerf, minside):
    w, h = rect
    if depth == 0 or (w < 2 * minside and h < 2 * minside):
        return [rect]
    vertical = (w >= h and w >= 2 * minside) or h < 2 * minside
    if rnd.random() < 0.25 and w >= 2 * minside and h >= 2 * minside:
        vertical = not vertical
    if vertical:
        a = rnd.randint(int(w * 0.2), int(w * 0.8)); a = max(minside, min(a, w - kerf - minside))
        return split((a, h), depth - 1, kerf, minside) + split((w - a - kerf, h), depth - 1, kerf, minside)
    a = rnd.randint(int(h * 0.2), int(h * 0.8)); a = max(minside, min(a, h - kerf - minside))
    return split((w, a), depth - 1, kerf, minside) + split((w, h - a - kerf), depth - 1, kerf, minside)

def perfect(name, W, H, kerf, sheets, depth, rotation, minside=120):
    items = []
    for _ in range(sheets):
        items += [[w, h, 1] for (w, h) in split((W, H), depth, kerf, minside)]
    sheet(name, W, H, kerf, items, rotation, f'{sheets} chapas cortadas sem sobra', optimum=sheets)

perfect('perfeito-3-fundo', 1830, 2750, 4, 3, 4, True)
perfect('perfeito-10', 1830, 2750, 4, 10, 3, True)
perfect('perfeito-sem-girar', 1830, 2750, 4, 6, 3, False)
perfect('perfeito-laser', 1200, 3000, 2, 8, 4, True, minside=80)
perfect('perfeito-raso', 2200, 1600, 3, 12, 2, True)
# Realistic
sheet('cozinha-completa', 1830, 2750, 4, [[720, 560, 18], [720, 300, 12], [560, 300, 14], [2150, 600, 4], [900, 560, 6], [600, 400, 20], [400, 150, 30], [1800, 600, 4], [880, 580, 8], [720, 450, 10]], True, 'cozinha com torres e gavetas')
sheet('guarda-roupa', 1830, 2750, 4, [[550, 2400, 4], [550, 1000, 6], [470, 2400, 3], [500, 950, 8], [470, 180, 12], [940, 120, 10]], False, 'guarda-roupa, veio da madeira')
sheet('meia-chapa', 1830, 2750, 4, [[930, 1400, 5], [920, 1380, 6], [900, 1360, 4], [450, 680, 9], [440, 300, 7]], True, 'peças perto de meia chapa')
sheet('laser-variado', 1500, 3000, 2, [[rnd.randint(60, 900), rnd.randint(60, 1200), rnd.randint(1, 5)] for _ in range(40)], True, 'laser, 40 medidas')
sheet('prateleiras', 1830, 2750, 4, [[1800, 300, 14], [1200, 300, 10], [900, 250, 16], [600, 300, 12]], True, 'muitas tiras compridas')
json.dump(cases, open('sheetCases.json', 'w'), indent=1)
for c in cases: print(c['name'], sum(i[2] for i in c['items']), c.get('optimum'))
