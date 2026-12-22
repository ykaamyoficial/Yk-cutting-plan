# Como ligar o Premium

O código do Premium já está pronto. Enquanto as configurações abaixo não forem feitas, o site funciona igual, só que o Premium aparece como "está chegando". Nenhuma cobrança acontece até você ligar o Mercado Pago com as credenciais de produção.

**Como funciona:** a pessoa entra com um link que chega no e-mail (sem senha, pelo Supabase). Ao assinar, ela vai para a página do Mercado Pago e paga lá. O Mercado Pago avisa o site, o site confere a assinatura direto no Mercado Pago e libera o Premium. As ordens na nuvem e os materiais salvos só abrem para quem tem assinatura ativa, e quem garante isso é o próprio banco de dados.

## 1. Supabase (login e banco de dados)

1. Entre em https://supabase.com/dashboard e clique em **New project**. Escolha a região **South America (São Paulo)**.
2. No projeto, abra **SQL Editor** no menu da esquerda, clique em **New query**, cole todo o arquivo `supabase/migrations/20261222000000_premium.sql` e clique em **Run**.
3. Abra **Authentication** > **URL Configuration**:
   - **Site URL:** o endereço do site, por exemplo `https://plano-de-corte.pages.dev`
   - **Redirect URLs:** clique em **Add URL** e adicione `https://plano-de-corte.pages.dev/**` e `https://*.plano-de-corte.pages.dev/**` (para as prévias)
4. Abra **Project Settings** > **API Keys** e anote três coisas: o **Project URL**, a **Publishable key** e a **Secret key**. A Secret key nunca vai no site, só no servidor.

## 2. Mercado Pago (assinatura)

1. Entre em https://www.mercadopago.com.br/developers/panel/app e clique em **Criar aplicação**.
2. Na aplicação, abra **Credenciais de teste** e anote o **Access Token**. Comece pelo de teste: ele não cobra ninguém.
3. Abra **Webhooks** > **Configurar notificações**:
   - **URL:** `https://plano-de-corte.pages.dev/api/mercadopago-webhook`
   - **Eventos:** marque **Planos e assinaturas**
   - Salve e anote a **Assinatura secreta**.
4. Quando os testes estiverem certos, troque pelo **Access Token** de **Credenciais de produção**. A partir daí a cobrança é real.

## 3. Cloudflare Pages (onde o site roda)

No projeto do Cloudflare, abra **Settings** > **Variables and Secrets** e clique em **Add** para cada linha:

| Nome | Valor | Tipo |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Project URL do Supabase | Text |
| `VITE_SUPABASE_ANON_KEY` | Publishable key do Supabase | Text |
| `SUPABASE_URL` | Project URL do Supabase | Text |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key do Supabase | Secret |
| `MP_ACCESS_TOKEN` | Access Token do Mercado Pago | Secret |
| `MP_WEBHOOK_SECRET` | Assinatura secreta do webhook | Secret |
| `APP_URL` | `https://plano-de-corte.pages.dev` | Text |
| `PREMIUM_PRICE_BRL` | `19.90` (valor cobrado por mês) | Text |
| `VITE_PREMIUM_PRICE_LABEL` | `R$ 19,90 por mês` (texto que aparece no site) | Text |

Depois de salvar, abra **Deployments** e clique em **Retry deployment** no último, para o site ser montado com as configurações novas.

## O que fica em cada plano

- **Grátis:** corte de barras e chapas, desenho de cada corte, relatório em PDF e trabalho salvo no navegador.
- **Premium:** ordens salvas na nuvem, biblioteca de materiais e colar medidas do Excel.

## Arquivos

- `src/premium/`: telas do Premium (login, assinatura, ordens na nuvem, materiais, colar do Excel)
- `functions/api/checkout.ts`: cria a assinatura no Mercado Pago
- `functions/api/mercadopago-webhook.ts`: recebe o aviso do Mercado Pago e libera ou bloqueia o Premium
- `supabase/migrations/20261222000000_premium.sql`: tabelas e regras de acesso
