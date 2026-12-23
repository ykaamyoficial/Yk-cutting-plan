"""Audit orders with leftovers and extra sizes. python3 gen_leftovers.py <seed> <out.json> ; fixed seed so a round repeats."""
import json, random, sys
seed = int(sys.argv[1]); rnd = random.Random(seed)
SHEETS = [(1830, 2750), (1850, 2750), (2200, 1600), (1220, 2440), (1250, 2500)]
BARS = [6000, 6000, 3000, 5800, 12000]
cases = []
for i in range(20):
    W, H = rnd.choice(SHEETS); kerf = rnd.choice([0, 3, 4]); margin = rnd.choice([0, 5, 10]); rot = rnd.random() < 0.75
    iw, ih = W - 2 * margin, H - 2 * margin
    items = []
    for _ in range(rnd.randint(2, 7)):
        w = rnd.randint(150, min(1100, iw)); h = rnd.randint(100, min(900, ih))
        items.append([w, h, rnd.randint(1, 18)])
    extras = []
    for k in range(rnd.randint(1, 5)):  # leftovers from earlier jobs
        extras.append({'id': f'L{k}', 'w': rnd.randint(250, W - 100), 'h': rnd.randint(250, H // 2), 'q': rnd.randint(1, 3), 'kind': 'leftover'})
    if i % 3 == 0:  # a half sheet sold by the shop
        extras.append({'id': 'N1', 'w': W, 'h': H // 2, 'q': None, 'kind': 'new'})
    cases.append({'kind': 'sheet', 'name': f'ls{seed}-{i:02d}', 'sheet': [W, H], 'kerf': kerf, 'edgeMargin': margin, 'rotation': rot, 'items': items, 'extras': extras})
for i in range(20):
    L = rnd.choice(BARS); kerf = rnd.choice([0, 2, 3, 4])
    items = {}
    for _ in range(rnd.randint(1, 8)):
        l = rnd.randint(150, min(L, 3000)); items[l] = items.get(l, 0) + rnd.randint(1, 15)
    extras = []
    for k in range(rnd.randint(1, 6)):
        extras.append({'id': f'L{k}', 'len': rnd.randint(300, L - 200), 'q': rnd.randint(1, 4), 'kind': 'leftover'})
    if i % 3 == 0:
        extras.append({'id': 'N1', 'len': L // 2, 'q': None, 'kind': 'new'})
    cases.append({'kind': 'linear', 'name': f'lb{seed}-{i:02d}', 'stock': L, 'kerf': kerf, 'items': [[l, q] for l, q in items.items()], 'extras': extras})
json.dump(cases, open(sys.argv[2], 'w'))
print(len(cases), 'cases')
