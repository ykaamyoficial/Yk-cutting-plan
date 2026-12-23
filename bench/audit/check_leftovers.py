"""Independent checker for plans with leftovers: python3 check_leftovers.py cases.json dump.json
Checks every plan on its own (pieces, sizes, kerf, margin, leftover counts) and compares the new
material with and without the extra stock (it must never be more)."""
import json, sys
cases = {c['name']: c for c in json.load(open(sys.argv[1]))}
dump = json.load(open(sys.argv[2]))
bad = worse = better = 0
saved_new = 0.0
for d in dump:
    c = cases[d['name']]; errs = []
    def check_linear(bars, extras):
        need = {}
        for l, q in c['items']: need[l] = need.get(l, 0) + q
        got = {}; used = {}
        allowed = {c['stock']} | {e['len'] for e in extras}
        limit = {e['id']: e['q'] for e in extras if e['kind'] == 'leftover'}
        for b in bars:
            if b['len'] not in allowed: errs.append(f"bar length {b['len']} not in plan")
            if b['kind'] == 'leftover':
                used[b['id']] = used.get(b['id'], 0) + 1
                match = [e for e in extras if e['id'] == b['id']]
                if not match or match[0]['len'] != b['len']: errs.append('leftover id/length mismatch')
            p = b['pieces']
            whole = len(p) == 1 and p[0] == b['len']
            if not whole and sum(p) + c['kerf'] * len(p) > b['len']: errs.append(f"bar over length {b['len']} {p}")
            for l in p: got[l] = got.get(l, 0) + 1
        for k, n in used.items():
            if n > limit.get(k, 0): errs.append(f'leftover {k} used {n} > {limit.get(k)}')
        if got != need: errs.append('piece counts differ')
        new = sum(b['len'] for b in bars if b['kind'] == 'new')
        return new
    def check_sheet(sheets, extras):
        k = c['kerf']; m = c['edgeMargin']; rot = c['rotation']
        items = {f'm{i}': (w, h, q) for i, (w, h, q) in enumerate(c['items'])}
        allowed = {tuple(c['sheet'])} | {(e['w'], e['h']) for e in extras}
        limit = {e['id']: e['q'] for e in extras if e['kind'] == 'leftover'}
        got = {}; used = {}
        for s in sheets:
            W, H = s['w'], s['h']
            if (W, H) not in allowed: errs.append(f'sheet size {W}x{H} not in plan')
            if s['kind'] == 'leftover':
                used[s['id']] = used.get(s['id'], 0) + 1
                match = [e for e in extras if e['id'] == s['id']]
                if not match or (match[0]['w'], match[0]['h']) != (W, H): errs.append('leftover id/size mismatch')
            rects = []
            for iid, x, y, w, h, r in s['pieces']:
                ow, oh, _ = items[iid]
                if r and not rot: errs.append('rotated without permission')
                if (w, h) != ((oh, ow) if r else (ow, oh)): errs.append(f'size mismatch {iid}')
                if x < m - 1e-6 or y < m - 1e-6 or x + w > W - m + 1e-6 or y + h > H - m + 1e-6: errs.append(f'outside usable area {iid}')
                rects.append((x, y, w, h)); got[iid] = got.get(iid, 0) + 1
            for i in range(len(rects)):
                for j in range(i + 1, len(rects)):
                    a, b = rects[i], rects[j]
                    if not (a[0] + a[2] + k <= b[0] + 1e-6 or b[0] + b[2] + k <= a[0] + 1e-6 or a[1] + a[3] + k <= b[1] + 1e-6 or b[1] + b[3] + k <= a[1] + 1e-6):
                        errs.append('overlap or kerf missing'); break
        for kk, n in used.items():
            if n > limit.get(kk, 0): errs.append(f'leftover {kk} used {n} > {limit.get(kk)}')
        for iid, (w, h, q) in items.items():
            if got.get(iid, 0) != q: errs.append(f'count {iid} {got.get(iid, 0)}/{q}')
        return sum(s['w'] * s['h'] for s in sheets if s['kind'] == 'new')
    if c['kind'] == 'linear':
        a = check_linear(d['plain'], []); b = check_linear(d['extras'], c['extras']); unit = c['stock']
    else:
        a = check_sheet(d['plain'], []); b = check_sheet(d['extras'], c['extras']); unit = c['sheet'][0] * c['sheet'][1]
    nl = sum(1 for x in d['extras'] if x['kind'] == 'leftover')
    tag = ''
    if b > a: worse += 1; tag = 'WORSE'
    elif b < a: better += 1; saved_new += (a - b) / unit; tag = f'saves {(a - b) / unit:.2f}'
    if errs: bad += 1; print('INVALID', d['name'], errs[:3])
    print(f"{d['name']:10s} new {a / unit:6.2f} -> {b / unit:6.2f}  leftovers used {nl:2d}  {d['ms']:5d} ms {tag}")
print(f'checked {len(dump)} orders: invalid {bad}, worse {worse}, better {better}, new material saved {saved_new:.2f} whole stock units')
