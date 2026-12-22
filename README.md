# Plano de Corte

Gerador de plano de corte de **barras** (corte linear) e **chapas**, feito em React + TypeScript + Vite.
Calcula quantas barras ou chapas inteiras são necessárias, mostra o desenho de cada corte e gera um relatório para imprimir ou salvar em PDF.

## Rodar no computador

```bash
npm ci          # instala os pacotes
npm run dev     # abre o app em http://localhost:5173
npm test        # roda os testes
npm run build   # gera o site pronto na pasta dist/
```

Para ligar a parte Premium (login, assinatura e nuvem), veja o arquivo [PREMIUM.md](PREMIUM.md).

O backend opcional fica em `server/` e tem os próprios pacotes e testes (`cd server && npm ci && npm test`). O site não precisa dele.

## Publicar no Cloudflare Pages

O site é estático: o Cloudflare só precisa rodar o build e publicar a pasta `dist`.

1. Entre em https://dash.cloudflare.com e, no menu da esquerda, abra **Workers & Pages**.
2. Clique em **Create application**. No fim da página, clique no link para continuar no **Pages** e escolha **Import an existing Git repository**.
3. Escolha **GitHub**, autorize o Cloudflare se ele pedir e selecione o repositório **Yk-cutting-plan**. Clique em **Begin setup**.
4. Na tela **Set up builds and deployments**, preencha:
   - **Project name:** `plano-de-corte` (vira o endereço `plano-de-corte.pages.dev`, se estiver livre)
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
5. Clique em **Save and Deploy**.

A versão do Node vem do arquivo `.node-version`. Cada ramo enviado ao GitHub ganha um endereço de prévia próprio, e a `main` vira o site oficial.

### Domínio próprio

Depois de comprar o domínio, abra o projeto no Cloudflare, vá na aba **Custom domains** e clique em **Set up a custom domain**.
