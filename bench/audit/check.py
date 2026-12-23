"""Independent checker: python3 check.py cases.json dump.json [shrunk]  (shrunk=engine got the inner sheet, no margin)"""
import json, sys
cases = {c['name']: c for c in json.load(open(sys.argv[1]))}
dump = json.load(open(sys.argv[2])); shrunk = len(sys.argv) > 3
bad = 0
for d in dump:
    c = cases[d['name']]; errs = []
    if c['kind'] == 'linear':
        L, k = c['stock'], c['kerf']
        need = {}
        for l, q in c['items']: need[l] = need.get(l, 0) + q
        got = {}
        for b in d['bars']:
            for l in b: got[l] = got.get(l, 0) + 1
            if sum(b) + k * (len(b) - 1) > L: errs.append(f'bar over length {b}')
        if got != need: errs.append('piece counts differ')
    else:
        W, H = c['sheet']; k = c['kerf']; m = c.get('edgeMargin', 0); rot = c['rotation']
        off = m if shrunk else 0  # shrunk engine coordinates start at the inner corner
        items = {f'm{i}': (w, h, q) for i, (w, h, q) in enumerate(c['items'])}
        got = {}
        for s in d['sheets']:
            rects = []
            for iid, x, y, w, h, r in s:
                x += off; y += off
                ow, oh, _ = items[iid]
                if r and not rot: errs.append('rotated without permission')
                if (w, h) != ((oh, ow) if r else (ow, oh)): errs.append(f'size mismatch {iid}')
                if x < m - 1e-6 or y < m - 1e-6 or x + w > W - m + 1e-6 or y + h > H - m + 1e-6: errs.append(f'outside usable area {iid} {x},{y},{w},{h}')
                rects.append((x, y, w, h)); got[iid] = got.get(iid, 0) + 1
            for i in range(len(rects)):
                for j in range(i + 1, len(rects)):
                    a, b = rects[i], rects[j]
                    if not (a[0] + a[2] + k <= b[0] + 1e-6 or b[0] + b[2] + k <= a[0] + 1e-6 or a[1] + a[3] + k <= b[1] + 1e-6 or b[1] + b[3] + k <= a[1] + 1e-6):
                        errs.append('overlap or kerf missing'); break
        for iid, (w, h, q) in items.items():
            if got.get(iid, 0) != q: errs.append(f'count {iid} {got.get(iid,0)}/{q}')
    if errs: bad += 1; print('INVALID', d['name'], errs[:3])
print(f'checked {len(dump)} plans, invalid {bad}')
