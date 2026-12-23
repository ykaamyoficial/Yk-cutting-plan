# Benchmark do motor de corte

Casos em `src/tests/fixtures/engineCases.json` (gerados por `make_cases.py`, com semente fixa).

Rodar o motor atual:

```
TIME_LIMIT_MS=3000 BENCH_OUT=/tmp/novo.json npx vitest run --config bench/vitest.config.ts
```

Rodar outros casos: `CASES=/caminho/casos.json`. Rodar outra versão do motor (por exemplo uma cópia antiga de `src/domain`): `ENGINE_DIR=/caminho/para/domain`.

Resultado em 23/12/2026 (barras usadas; o limite é o mínimo possível provado):

| Caso | Antes | Almox+ (heurística) | Agora | Mínimo |
| --- | --- | --- | --- | --- |
| portao-metalon | 15 | 15 | 15 | 15 |
| estrutura-galpao | 36 | 36 | 36 | 36 |
| moveis-tubo | 28 | 27 | 27 | 27 |
| pedido-grande | 106 | 106 | 104 | 104 |
| barra-12m | 35 | 34 | 34 | 34 |
| perto-da-metade | 21 | 21 | 21 | 21 |
| aleatorio-50 | 15 | 15 | 15 | 15 |
| aleatorio-150 | 35 | 35 | 35 | 35 |
| trincas-perfeitas | 28 | 26 | 25 | 25 |
| pares-perfeitos | 30 | 30 | 30 | 30 |
| armario-cozinha (chapas) | 4 | 4 | 4 | 4 |
| laser-aco (chapas) | 5 | 5 | 5 | 5 |
| sem-girar (chapas) | 4 | 4 | 4 | 4 |
| muitas-pequenas (chapas) | 2 | 2 | 2 | 2 |
| cortes-perfeitos (chapas) | 7 | 7 | 7 | 6 |

"Antes" travava a tela por 5 s em 4 casos de barras. Agora o cálculo roda num Web Worker, com 3 s de limite para barras e 2 s para chapas.

Métodos: limites de Martello-Toth (L2) e da relaxação linear por geração de colunas (Gilmore-Gomory), arredondamento da solução linear, correção sequencial de valores (Mukhacheva e Belov), eliminação de barras e montagem por padrões do motor do Almox+, e busca exata por bin completion (Korf). Nas chapas: MaxRects com várias regras, a eliminação do Almox+ e reinícios aleatórios com semente fixa, até o limite de área.

## Motor do servidor do Almox+ (com OR-Tools)

Medido em 23/12/2026 com `ortools` 9.15 instalado só no computador de teste, 10 s por caso: barras 343 no total (o motor novo usa 342; a diferença é trincas-perfeitas, 26 contra 25), chapas iguais aos outros motores nos 5 casos. A camada exata de chapas do Almox+ só roda com até 40 peças e 12 chapas.

## Chapas: casos mais difíceis

`src/tests/fixtures/sheetCases.json` (gerados por `make_sheet_cases.py` e `make_slack_cases.py`): 5 casos de chapas cortadas inteiras (o ótimo é conhecido), 6 casos com as mesmas peças um pouco menores (o ótimo é no máximo o número de chapas de origem) e 5 casos reais.

| Caso | Antes | Almox+ (heurística) | Almox+ (servidor) | Agora | Mínimo provado | Ótimo |
| --- | --- | --- | --- | --- | --- | --- |
| perfeito-3-fundo | 4 | 4 | 4 | 4 | 3 | 3 |
| perfeito-10 | 11 | 11 | 11 | 11 | 10 | 10 |
| perfeito-sem-girar | 7 | 7 | 7 | 7 | 6 | 6 |
| perfeito-laser | 9 | (mais de 100 medidas) | (idem) | 9 | 8 | 8 |
| perfeito-raso | 13 | 13 | 13 | 13 | 12 | 12 |
| folga-6 | 7 | 7 | 7 | 7 | 6 | 6 |
| folga-10 | 11 | 11 | 11 | 11 | 10 | 10 |
| folga-sem-girar | 9 | 9 | 9 | 9 | 8 | 8 |
| folga-laser | 7 | 7 | 7 | 7 | 6 | 6 |
| folga-grande | 21 | (mais de 100 medidas) | (idem) | 21 | 19 | até 20 |
| folga-fina | 13 | 13 | 13 | 13 | 12 | 12 |
| cozinha-completa | 9 | 9 | 9 | 9 | 8 | ? |
| guarda-roupa | 5 | 5 | 5 | 5 | 4 | ? |
| meia-chapa | 6 | 6 | 6 | 6 | 6 (antes 5) | 6 |
| laser-variado | 10 | 10 | 10 | 10 | 10 | 10 |
| prateleiras | 4 | 4 | 4 | 4 | 4 | 4 |

Nos casos de ótimo conhecido, todos os motores ficam 1 chapa acima. O CP-SAT do Almox+ também não achou as 6 chapas de cortes-perfeitos em 50 s (resultado: desconhecido), e provou que meia-chapa não cabe em 5.

Testados e deixados de fora por não salvarem nenhuma chapa: montar planos a partir de um banco de layouts (cobertura de conjuntos, Monaci e Toth), esvaziar a chapa mais vazia com trocas (Lodi, Martello e Vigo) e encher chapa por chapa com cortes de guilhotina.

Ficaram: um limite inferior mais forte (peças mais largas ou mais altas que meia chapa, Martello e Vigo), que prova o mínimo de meia-chapa em 2 ms, e a parada antecipada: as tentativas param quando um terço do tempo passa sem salvar chapa (de 2 s para cerca de 0,7 s nos casos travados).

## Chapas em fileiras retas e auditorias (23/12/2026)

Novo nas chapas: planos em faixas retas (cada faixa recebe as peças por uma mochila, a faixa que menos perde vai primeiro), com correção de valores entre rodadas; o "finite best strip" (Berkey e Wang; Lodi, Martello e Vigo), que corta o pedido todo em faixas e arruma as faixas nas chapas com o motor de barras; desempate por última chapa mais vazia e depois por chapas cortadas só com cortes retos de ponta a ponta; e um polimento que refaz em fileiras retas a chapa que precisaria de corte interrompido.

Auditoria (`bench/audit`: `gen.py` gera os pedidos com semente fixa, `check.py` confere cada plano por fora, `baseline.py` é uma prateleira simples independente, `quality.py` conta cortes interrompidos). "Antes" é o motor do commit 88d9899, 2 s por pedido:

| Rodada | Chapas antes | Chapas agora | Barras antes | Barras agora |
| --- | --- | --- | --- | --- |
| 1 (semente 101, 24 + 16 pedidos) | 104 (74,5%) | 104 (74,5%) | 672 | 672 |
| 2 (semente 202, pedidos novos) | 137 (70,3%) | 135 (71,2%) | 564 | 564 |
| 3 (semente 303, pedidos novos) | 123 (79,9%) | 123 (79,9%) | 444 | 444 |

Chapas com corte interrompido na rodada 1: de 20 para 4 (em 104). Todos os planos passaram na conferência independente; a prateleira simples nunca ganhou do motor. Contra o motor do servidor do Almox+ (OR-Tools, 10 s), entre chapas e barras: rodada 1 empate (776), rodada 2 702 contra 699 do motor novo, rodada 3 empate (567); em nenhum pedido o Almox+ usou menos. Barras b101-05 e b101-09 ficam 1 acima do limite também no OR-Tools com 120 s.
