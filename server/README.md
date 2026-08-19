# Backend — Gerador de plano de corte

API de persistência para os pedidos de corte (linear e por chapas). O frontend em `src/` continua funcionando sozinho sem este backend (permanece um site estático publicado no GitHub Pages) — este servidor é opcional e resolve a lacuna de "atualizar a página apaga tudo".

## Stack

- **Fastify** + **TypeScript** — servidor HTTP.
- **Prisma** + **SQLite** — persistência (troque para Postgres em produção trocando `DATABASE_URL` e o `provider` em `prisma/schema.prisma`).
- **Zod** — validação do corpo das requisições.
- **Vitest** — testes de rota via `app.inject` (sem precisar subir um socket real).

## Como rodar localmente

```bash
cd server
npm install
npm run prisma:migrate   # cria/atualiza server/prisma/dev.db
npm run dev               # http://localhost:3001, com reload automático
```

Variáveis de ambiente (`server/.env`, já criado com valores padrão de dev — veja `.env.example`):

- `DATABASE_URL` — string de conexão do Prisma (`file:./dev.db` por padrão).
- `PORT` — porta do servidor (`3001` por padrão).
- `ALLOWED_ORIGINS` — origens liberadas no CORS, separadas por vírgula (por padrão só `http://localhost:5173`, a porta padrão do `npm run dev` do frontend).

## Rodar os testes

```bash
npm run test
```

## Build de produção

```bash
npm run build   # gera dist/
npm start        # roda dist/index.js
```

## Modelo de dados (v1)

Um pedido (`CuttingOrder` ou `SheetCuttingOrder`, exatamente como definidos em `src/domain/cutting/types.ts` e `src/domain/sheet-cutting/types.ts` no frontend) é guardado como JSON num único registro `Order`:

```
Order {
  id          String   // mesmo id gerado pelo frontend (crypto.randomUUID())
  type        "linear" | "sheet"
  ownerToken  String    // token anônimo de dono, gerado no primeiro POST
  name        String
  payload     String    // JSON.stringify(order)
  createdAt   DateTime
  updatedAt   DateTime
}
```

Não há login no v1: quem cria um pedido recebe um `ownerToken` (também devolvido no header `x-owner-token`) que o cliente deve guardar (ex.: `localStorage`) e reenviar em todas as chamadas seguintes para listar/ler/editar/apagar os próprios pedidos. Isso deixa a porta aberta para auth de verdade depois (ex.: trocar o token anônimo por um vinculado a uma conta) sem quebrar o schema.

## Contrato da API

Todas as rotas ficam sob `/api/orders`. Erros seguem o formato `{ "error": "<codigo>", "details"?: ... }`.

### `POST /api/orders`

Cria um pedido novo.

- Header opcional `x-owner-token`: se ausente, o servidor gera um token novo e o devolve.
- Body:
  ```json
  { "type": "linear", "order": { "id": "...", "name": "...", "plans": [...] } }
  ```
- `201`: `{ id, type, ownerToken, order, updatedAt }` (também no header `x-owner-token`).
- `409 order_already_exists`: já existe um pedido com esse `id`.
- `400 invalid_body`: corpo fora do formato esperado.

### `GET /api/orders`

Lista os pedidos do dono autenticado pelo header.

- Header obrigatório `x-owner-token`.
- `200`: `{ orders: [{ id, type, name, updatedAt }, ...] }` (lista enxuta, sem o payload completo).
- `401 missing_owner_token`.

### `GET /api/orders/:id`

- Header obrigatório `x-owner-token` (precisa bater com o dono do pedido).
- `200`: `{ id, type, order, updatedAt }`.
- `404 order_not_found`: não existe ou pertence a outro dono.
- `401 missing_owner_token`.

### `PUT /api/orders/:id`

Substitui nome e conteúdo (`plans`) de um pedido existente.

- Header obrigatório `x-owner-token`.
- Body: `{ "order": { "id": "...", "name": "...", "plans": [...] } }`.
- `200`: `{ id, type, order, updatedAt }`.
- `404 order_not_found`, `401 missing_owner_token`, `400 invalid_body`.

### `DELETE /api/orders/:id`

- Header obrigatório `x-owner-token`.
- `204` sem corpo em caso de sucesso.
- `404 order_not_found`, `401 missing_owner_token`.

## Próximos passos sugeridos (não implementados ainda)

- Integração no frontend (`frontend-architect`): módulo de cliente de API, salvar `ownerToken` no `localStorage`, telas de "meus pedidos"/salvar/carregar.
- Autenticação de verdade (ex.: magic link por e-mail) no lugar do token anônimo, quando fizer sentido.
- Deploy do servidor numa hospedagem própria (ex.: Fly.io/Render) + Postgres gerenciado — **decisão a confirmar com o usuário antes de provisionar qualquer recurso pago**.
- Endpoint de link compartilhável (somente leitura) para um pedido, se for um requisito desejado.
