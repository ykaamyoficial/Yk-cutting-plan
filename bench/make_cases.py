import json, random
cases = []
def lin(name, stock, kerf, items, note):
    d = {}
    for l, q in items: d[l] = d.get(l, 0) + q
    cases.append({'kind': 'linear', 'name': name, 'stock': stock, 'kerf': kerf, 'items': sorted([[l, q] for l, q in d.items()], reverse=True), 'note': note})
def sheet(name, W, H, kerf, items, rotation, note):
    cases.append({'kind': 'sheet', 'name': name, 'sheet': [W, H], 'kerf': kerf, 'items': items, 'rotation': rotation, 'note': note})

# Realistic bars
lin('portao-metalon', 6000, 3, [(2050, 8), (1480, 16), (980, 24), (430, 40), (300, 12)], 'portão de metalon, barra 6 m')
lin('estrutura-galpao', 6000, 3, [(5200, 6), (3150, 10), (2800, 14), (1950, 22), (1200, 30), (750, 18), (420, 36)], 'estrutura metálica variada')
lin('moveis-tubo', 6000, 3, [(1800, 12), (760, 48), (720, 48), (450, 96), (380, 64)], 'móveis de tubo, muitas peças pequenas')
lin('pedido-grande', 6000, 3, [(2930, 40), (2240, 60), (1610, 80), (1180, 90), (870, 70), (640, 60), (310, 100)], '500 peças')
lin('barra-12m', 12000, 4, [(5900, 9), (4100, 15), (3600, 21), (2700, 33), (1900, 40), (850, 55)], 'barra de 12 m, disco de 4 mm')
lin('perto-da-metade', 6000, 3, [(3010, 10), (2995, 14), (2980, 9), (1500, 7), (1490, 11)], 'peças perto de meia barra')
rnd = random.Random(7)
lin('aleatorio-50', 6000, 3, [(rnd.randint(500, 3000), 1) for _ in range(50)], '50 medidas aleatórias')
lin('aleatorio-150', 6000, 3, [(rnd.randint(200, 2500), 1) for _ in range(150)], '150 medidas aleatórias')
# Perfect triplets: each bar is exactly 3 pieces (with kerf), optimum = 25 bars
items = []
for _ in range(25):
    while True:
        a = rnd.randint(1500, 2600); b = rnd.randint(1500, 2600); c = 6000 - (a + 3) - (b + 3) - 3
        if 1500 <= c <= 2600: break
    items += [(a, 1), (b, 1), (c, 1)]
lin('trincas-perfeitas', 6000, 3, items, 'cada barra fecha exato com 3 peças: o ótimo é 25')
# Perfect pairs + fillers
items = []
for _ in range(30):
    a = rnd.randint(800, 5000); items += [(a, 1), (6000 - (a + 3) - 3, 1)]
lin('pares-perfeitos', 6000, 3, items, 'cada barra fecha exato com 2 peças: o ótimo é 30')

# Sheets
sheet('armario-cozinha', 1830, 2750, 4, [[720, 560, 12], [720, 300, 8], [560, 300, 10], [900, 560, 4], [600, 400, 16], [400, 150, 24], [1800, 600, 2]], True, 'peças de armário em MDF')
sheet('laser-aco', 1200, 3000, 2, [[rnd.randint(80, 700), rnd.randint(80, 900), rnd.randint(1, 6)] for _ in range(25)], True, 'chapa de aço no laser, 25 medidas')
sheet('sem-girar', 1830, 2750, 4, [[600, 900, 10], [450, 700, 14], [300, 500, 20], [1000, 400, 6]], False, 'peças que não podem girar (veio da madeira)')
sheet('muitas-pequenas', 1220, 2440, 3, [[rnd.randint(50, 300), rnd.randint(50, 300), rnd.randint(4, 15)] for _ in range(20)], True, 'muitas peças pequenas')
# Perfect guillotine split: each sheet cut into pieces exactly, optimum known
def split(rect, depth):
    w, h = rect
    if depth == 0 or (w < 300 and h < 300):
        return [rect]
    if (w >= h and w >= 300) or h < 300:
        a = rnd.randint(int(w * 0.25), int(w * 0.75)); return split((a, h), depth - 1) + split((w - a - 4, h), depth - 1)
    a = rnd.randint(int(h * 0.25), int(h * 0.75)); return split((w, a), depth - 1) + split((w, h - a - 4), depth - 1)
items = []
for _ in range(6):
    items += [[w, h, 1] for (w, h) in split((1830, 2750), 3)]
sheet('cortes-perfeitos', 1830, 2750, 4, items, True, '6 chapas cortadas sem sobra: o ótimo é 6')
json.dump(cases, open('src/tests/fixtures/engineCases.json', 'w'), indent=1)
print(len(cases), [ (c['name'], sum(i[-1] for i in c['items'])) for c in cases])
