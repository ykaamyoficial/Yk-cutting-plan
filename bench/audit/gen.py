"""Audit orders. python3 gen.py <seed> <out.json> ; fixed seed so a round repeats."""
import json, random, sys
seed = int(sys.argv[1]); rnd = random.Random(seed)
SHEETS = [(1830, 2750), (1850, 2750), (2200, 1600), (1220, 2440), (1500, 3000), (1250, 2500), (2440, 1220)]
BARS = [6000, 6000, 6000, 3000, 12000, 5800]
cases = []
def sheet(name, W, H, kerf, margin, items, rot):
    cases.append({'kind': 'sheet', 'name': name, 'sheet': [W, H], 'kerf': kerf, 'edgeMargin': margin, 'items': items, 'rotation': rot})
def bar(name, L, kerf, items):
    d = {}
    for l, q in items: d[l] = d.get(l, 0) + q
    cases.append({'kind': 'linear', 'name': name, 'stock': L, 'kerf': kerf, 'items': [[l, q] for l, q in d.items()]})

for i in range(24):
    W, H = rnd.choice(SHEETS); kerf = rnd.choice([0, 2, 3, 4, 5]); margin = rnd.choice([0, 0, 5, 10, 15]); rot = rnd.random() < 0.75
    style = i % 8
    iw, ih = W - 2 * margin, H - 2 * margin
    def fits(w, h): return (w <= iw and h <= ih) or (rot and h <= iw and w <= ih)
    items = []
    if style == 0:   # few sizes, many repeats (workshop batch)
        for _ in range(rnd.randint(1, 3)): items.append([rnd.randint(200, 900), rnd.randint(100, 700), rnd.randint(10, 80)])
    elif style == 1: # long strips
        for _ in range(rnd.randint(2, 5)): items.append([rnd.randint(int(iw * 0.6), iw), rnd.randint(60, 300), rnd.randint(4, 20)])
    elif style == 2: # tiny pieces
        for _ in range(rnd.randint(5, 12)): items.append([rnd.randint(30, 150), rnd.randint(30, 150), rnd.randint(5, 40)])
    elif style == 3: # nearly full-size pieces
        for _ in range(rnd.randint(1, 3)): items.append([rnd.randint(int(iw * 0.55), iw), rnd.randint(int(ih * 0.4), ih), rnd.randint(1, 6)])
    elif style == 4: # furniture mix
        for _ in range(rnd.randint(5, 9)): items.append([rnd.choice([300, 400, 450, 500, 560, 600, 720, 900]), rnd.choice([100, 150, 300, 350, 400, 560, 600]), rnd.randint(2, 16)])
    elif style == 5: # random many sizes
        for _ in range(rnd.randint(15, 40)): items.append([rnd.randint(50, iw // 2), rnd.randint(50, ih // 2), rnd.randint(1, 4)])
    elif style == 6: # one size big quantity (like Henrique)
        items.append([rnd.randint(250, 800), rnd.randint(150, 500), rnd.randint(40, 150)]); items.append([rnd.randint(300, 700), rnd.randint(60, 150), rnd.randint(10, 60)])
    else:            # medium mixed
        for _ in range(rnd.randint(3, 8)): items.append([rnd.randint(100, 1200), rnd.randint(100, 1200), rnd.randint(1, 12)])
    items = [it for it in items if fits(it[0], it[1])] or [[min(300, iw), min(200, ih), 5]]
    sheet(f's{seed}-{i:02d}-{["lote","tiras","miudas","grandes","movel","aleat","repete","misto"][style]}', W, H, kerf, margin, items, rot)

for i in range(16):
    L = rnd.choice(BARS); kerf = rnd.choice([0, 2, 3, 4]); style = i % 4
    if style == 0: items = [(rnd.randint(200, L // 2), rnd.randint(5, 60)) for _ in range(rnd.randint(2, 6))]
    elif style == 1: items = [(rnd.randint(100, L - 10), 1) for _ in range(rnd.randint(20, 120))]
    elif style == 2: items = [(rnd.randint(int(L * 0.3), int(L * 0.55)), rnd.randint(2, 30)) for _ in range(rnd.randint(3, 8))]
    else: items = [(rnd.choice([300, 450, 600, 750, 900, 1200, 1500, 1800, 2400]), rnd.randint(2, 40)) for _ in range(rnd.randint(3, 7))]
    bar(f'b{seed}-{i:02d}-{["lote","aleat","metade","padrao"][style]}', L, kerf, items)
json.dump(cases, open(sys.argv[2], 'w'), indent=1)
print(len(cases), 'cases')
