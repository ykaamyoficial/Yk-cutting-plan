import json, random
rnd = random.Random(77)
exec(open('make_sheet_cases.py').read().split("perfect('perfeito-3-fundo'")[0].replace("rnd = random.Random(31)\ncases = []\n", ""), globals())
cases = []
def slack(name, W, H, kerf, sheets, depth, rotation, shrink, minside=120):
    items = []
    for _ in range(sheets):
        for (w, h) in split((W, H), depth, kerf, minside):
            items.append([max(30, int(w * (1 - rnd.uniform(0, shrink)))), max(30, int(h * (1 - rnd.uniform(0, shrink)))), 1])
    sheet(name, W, H, kerf, items, rotation, f'{sheets} chapas, peças um pouco menores', optimum=sheets)
slack('folga-6', 1830, 2750, 4, 6, 3, True, 0.04)
slack('folga-10', 1830, 2750, 4, 10, 3, True, 0.03)
slack('folga-sem-girar', 1830, 2750, 4, 8, 3, False, 0.04)
slack('folga-laser', 1200, 3000, 2, 6, 4, True, 0.03, minside=80)
slack('folga-grande', 1830, 2750, 4, 20, 3, True, 0.05)
slack('folga-fina', 2200, 1600, 3, 12, 3, True, 0.015)
json.dump(cases, open('slackCases.json', 'w'), indent=1)
for c in cases: print(c['name'], sum(i[2] for i in c['items']), c.get('optimum'))
