"""Independent simple baselines for sheets: shelf packing (FFDH / BFDH, both strip directions,
pieces laid flat or upright) and pure grids per measure. python3 baseline.py cases.json -> {name: best count}"""
import json, sys
def shelf(pieces, W, H, k, rot, mode, flat, transpose):
    if transpose: W, H = H, W
    ps = []
    for w, h in pieces:
        if transpose: w, h = h, w
        if rot:
            a, b = (max(w, h), min(w, h)) if flat else (min(w, h), max(w, h))
            if a + k > W + k: a, b = b, a
            w, h = a, b
        ps.append((w + k, h + k))
    ps.sort(key=lambda p: (-p[1], -p[0]))
    VW, VH = W + k, H + k
    sheets = []  # each: list of shelves [height, used width], used height
    for w, h in ps:
        if w > VW or h > VH: return 10**9
        placed = False
        cands = []
        for s in sheets:
            for sh in s['shelves']:
                if sh[0] >= h and VW - sh[1] >= w: cands.append((sh[0] - h if mode == 'best' else 0, s, sh))
                    
            if VH - s['used'] >= h: cands.append((10**8, s, None))
        if cands:
            cands.sort(key=lambda c: c[0])
            _, s, sh = cands[0]
            if sh is None: s['shelves'].append([h, w]); s['used'] += h
            else: sh[1] += w
            placed = True
        if not placed: sheets.append({'shelves': [[h, w]], 'used': h})
    return len(sheets)
out = {}
for c in json.load(open(sys.argv[1])):
    if c['kind'] != 'sheet': continue
    m = c.get('edgeMargin', 0); W, H = c['sheet'][0] - 2 * m, c['sheet'][1] - 2 * m; k = c['kerf']
    pieces = [(w, h) for w, h, q in c['items'] for _ in range(q)]
    best = min(shelf(pieces, W, H, k, c['rotation'], mode, flat, tr) for mode in ('first', 'best') for flat in (True, False) for tr in (False, True))
    out[c['name']] = best
json.dump(out, open(sys.argv[2], 'w')); print(out)
