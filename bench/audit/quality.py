"""Tie-break quality: sheets that need stopped cuts (not guillotine), and the emptiest sheet's usage. python3 quality.py cases.json dumpA dumpB"""
import json, sys
cases = {c['name']: c for c in json.load(open(sys.argv[1]))}
def guil(rects):
    if len(rects) <= 1: return True
    for ax in (0, 1):
        s = sorted(rects, key=lambda r: r[ax]); reach = s[0][ax] + s[0][ax + 2]
        for i in range(1, len(s)):
            if s[i][ax] >= reach - 1e-9: return guil(s[:i]) and guil(s[i:])
            reach = max(reach, s[i][ax] + s[i][ax + 2])
    return False
def stats(dump):
    out = {}
    for d in json.load(open(dump)):
        c = cases[d['name']]
        if c['kind'] != 'sheet': continue
        k = c['kerf']; A = c['sheet'][0] * c['sheet'][1]
        ng = sum(0 if guil([(x, y, w + k, h + k) for _, x, y, w, h, _ in s]) else 1 for s in d['sheets'])
        emp = min(sum(w * h for _, x, y, w, h, _ in s) for s in d['sheets']) / A * 100
        out[d['name']] = (len(d['sheets']), ng, emp)
    return out
a, b = stats(sys.argv[2]), stats(sys.argv[3])
ta = tb = 0
for n in a:
    ta += a[n][1]; tb += b[n][1]
    if a[n] != b[n]: print(f"{n:22} prev {a[n][0]} sheets, {a[n][1]} not straight, emptiest {a[n][2]:.0f}% | now {b[n][0]}, {b[n][1]}, {b[n][2]:.0f}%")
print('not-straight sheets total: prev', ta, 'now', tb, 'of', sum(v[0] for v in b.values()))
