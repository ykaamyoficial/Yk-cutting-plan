# Como ligar o Premium

O código do Premium já está pronto. Enquanto as configurações abaixo não forem feitas, o site funciona igual, só que o Premium aparece como "em breve". Nenhuma cobrança acontece até você ligar o Mercado Pago com as credenciais de produção.

**Como funciona:** a pessoa entra com um link que chega no e-mail (sem senha, pelo Supabase) e escolhe o plano:

- **Mensal, R$ 19,90:** assinatura no cartão, renova todo mês até ela cancelar em Conta. A pessoa digita o cartão no formulário seguro do próprio Mercado Pago, dentro do site (os números vão direto para o Mercado Pago). Isso evita a exigência da página de assinatura do Mercado Pago, que recusa o pagamento quando a conta do Mercado Pago da pessoa tem outro e-mail. Sem `VITE_MP_PUBLIC_KEY`, o mensal volta a abrir a página do Mercado Pago.
- **Anual, R$ 199 (R$ 179 na promoção de lançamento):** pago uma vez, no cartão à vista ou no Pix. Não renova sozinho.

Ela paga na página do Mercado Pago. O Mercado Pago avisa o site, o site confere o pagamento direto no Mercado Pago e libera o Premium até uma data (`access_until`). Quem decide o acesso é essa data, guardada no banco de dados: quando ela passa, o Premium fecha sozinho, mesmo sem aviso nenhum. Cada pagamento conta uma vez só, por mais que o aviso se repita, e aviso sem a assinatura secreta do Mercado Pago é recusado.

- **Pagamento recusado no mensal:** o Mercado Pago tenta de novo. O Premium continua até o fim do mês pago, mais 3 dias, e a página Conta mostra como trocar o cartão.
- **Cancelar:** em Conta. Para as cobranças e mantém o Premium até o fim do mês pago.
- **Desistir em 7 dias:** em Conta, "Desistir e receber o dinheiro de volta" devolve o último pagamento pelo Mercado Pago e encerra o Premium na hora (CDC art. 49; Decreto 7.962, art. 5).

> **Atenção ao endereço:** o projeto do Cloudflare se chama `plano-de-corte`, mas o endereço dele é **`https://plano-de-corte-37u.pages.dev`** (com `-37u`). Use sempre o endereço que o Cloudflare mostra em **Workers & Pages** > **plano-de-corte**, no topo da página. O endereço sem o `-37u` pode ser de outra pessoa: os links de entrada e os avisos de pagamento iriam para o site dela. Se o projeto for recriado, o endereço muda: troque em todos os lugares deste guia (Supabase, Mercado Pago e `APP_URL`).

## 0. Antes de ligar

- Revise as páginas **Termos de uso** (`#termos`) e **Política de privacidade** (`#privacidade`). São rascunhos: complete seu nome ou razão social, CPF ou CNPJ e e-mail de atendimento nas variáveis `VITE_SELLER_*` abaixo, e a data de publicação.
- A migração `supabase/migrations/20261224000000_subscription_v2.sql` já foi aplicada no Supabase (23/12/2026).

## 1. Supabase (login e banco de dados)

O projeto **plano-de-corte** já foi criado na organização Ykaamy Pro, na região de São Paulo, com as tabelas deste repositório (`supabase/migrations/`). Endereço: https://supabase.com/dashboard/project/tolrojzggsdihsezgbnl

1. Abra **Authentication** > **URL Configuration**:
   - **Site URL:** o endereço do site no Cloudflare, por exemplo `https://plano-de-corte-37u.pages.dev`
   - **Redirect URLs:** clique em **Add URL** e adicione `https://plano-de-corte-37u.pages.dev/**`
2. Abra **Project Settings** > **API Keys**. A **Secret key** você mesmo cola no Cloudflare (passo 3). Ela nunca vai no site nem no chat. As duas informações públicas já estão aqui:
   - **Project URL:** `https://tolrojzggsdihsezgbnl.supabase.co`
   - **Publishable key:** `sb_publishable_yDdUxnFqKaqkhYUOoOcr8g_bbSiLsAm`

## 2. Mercado Pago (cobrança)

1. Crie a conta de vendedor em https://www.mercadopago.com.br (os termos são seus de aceitar).
2. Entre em https://www.mercadopago.com.br/developers/panel/app e clique em **Criar aplicação**. O painel deixa escolher só uma solução: escolha **Assinaturas** (já feito em 23/12/2026).
   - **O anual usa Checkout Pro com a mesma aplicação.** A documentação do Mercado Pago não diz se as credenciais de uma aplicação criada como Assinaturas também criam pagamentos do Checkout Pro. Ela só diz que as credenciais são "vinculadas à aplicação" e sugere "uma aplicação para cada solução para manter tudo organizado", sem proibir. Por isso, no teste (passo 5), pague primeiro o anual: se a página do Mercado Pago abrir e o Premium liberar, a mesma aplicação serve para os dois planos.
   - Se o anual der erro ao abrir o pagamento (o site mostra "Não foi possível abrir o pagamento agora"), crie uma segunda aplicação com a solução **Checkout Pro** e me avise: o servidor passa a usar as credenciais dela só para o anual.
3. Na aplicação, abra **Credenciais de teste** e copie o **Access Token** de teste. Ele não cobra ninguém.
4. Abra **Webhooks** > **Configurar notificações**, no modo de teste:
   - **URL:** no modo de teste, `https://assinatura.plano-de-corte-37u.pages.dev/api/mercadopago-webhook`; no modo produção, `https://plano-de-corte-37u.pages.dev/api/mercadopago-webhook`
   - **Eventos:** marque **Pagamentos** e **Planos e assinaturas** (o segundo traz as cobranças do mensal).
   - Salve e copie a **Assinatura secreta**.
5. Teste com os cartões de teste do Mercado Pago, primeiro o anual (veja o aviso do passo 2) e depois o mensal. Quando estiver certo, repita os passos 3 e 4 no **modo produção** (Access Token de **Credenciais de produção** e webhook de produção). A partir daí a cobrança é real.

## 3. Cloudflare Pages (onde o Premium roda)

O GitHub Pages mostra só a parte grátis, porque não roda as funções do servidor (`functions/`). O Premium roda no Cloudflare Pages.

O projeto `plano-de-corte` já está ligado ao GitHub (23/12/2026): repositório `ykaamyoficial/Yk-cutting-plan`, ramo de produção `main`, build `npm run build`, saída `dist`. Cada envio para o `main` publica em `https://plano-de-corte-37u.pages.dev`, e cada outro ramo vira uma prévia em `https://<ramo>.plano-de-corte-37u.pages.dev`.

### Teste (prévia do ramo `assinatura`, sem cobrança real)

O teste roda na prévia `https://assinatura.plano-de-corte-37u.pages.dev`, com as chaves de **teste** do Mercado Pago, só no ambiente **Visualização** (Preview). A produção não muda. As variáveis sem segredo da prévia já estão lá: `APP_URL` (o endereço da prévia), `PREMIUM_PRICE_MONTHLY_BRL` 19.90, `PREMIUM_PRICE_YEARLY_BRL` 199, `PREMIUM_PROMO_YEARLY_BRL` 179, `PREMIUM_PROMO_UNTIL` 2027-01-31 (data só de teste), `SUPABASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

Faltam, no ambiente **Visualização**, as que você mesmo copia dos painéis (Workers e Pages > plano-de-corte > Configurações > Variáveis e segredos > + Adicionar):

| Nome | Valor | Tipo |
| --- | --- | --- |
| `VITE_MP_PUBLIC_KEY` | Public Key de **teste** do Mercado Pago | Texto |
| `MP_ACCESS_TOKEN` | Access Token de **teste** do Mercado Pago | Segredo |
| `MP_TEST_PAYER_EMAIL` | e-mail do **comprador de teste** do Mercado Pago (só na prévia; nunca em Produção) | Texto |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key do Supabase | Segredo |
| `MP_WEBHOOK_SECRET` | assinatura secreta do webhook de **teste** | Segredo |

No Mercado Pago, o webhook de teste aponta para `https://assinatura.plano-de-corte-37u.pages.dev/api/mercadopago-webhook`. No Supabase, a prévia precisa estar em **Authentication** > **URL Configuration** > **Redirect URLs**: `https://assinatura.plano-de-corte-37u.pages.dev/**`.

O teste usa o mesmo banco do Supabase da produção: as contas e assinaturas de teste ficam guardadas lá e podem ser apagadas depois.

### Produção (quando o teste der certo)

No ambiente **Produção**, as mesmas variáveis com as chaves **de produção**, sem `MP_TEST_PAYER_EMAIL`, mais:

| Nome | Valor | Tipo |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `https://tolrojzggsdihsezgbnl.supabase.co` | Texto |
| `VITE_SUPABASE_ANON_KEY` | `sb_publishable_yDdUxnFqKaqkhYUOoOcr8g_bbSiLsAm` | Texto |
| `SUPABASE_URL` | `https://tolrojzggsdihsezgbnl.supabase.co` | Texto |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key do Supabase | Segredo |
| `MP_ACCESS_TOKEN` | Access Token de produção | Segredo |
| `MP_WEBHOOK_SECRET` | assinatura secreta do webhook de produção | Segredo |
| `VITE_MP_PUBLIC_KEY` | Public Key de produção | Texto |
| `APP_URL` | `https://plano-de-corte-37u.pages.dev` | Texto |
| `PREMIUM_PRICE_MONTHLY_BRL` | `19.90` | Texto |
| `PREMIUM_PRICE_YEARLY_BRL` | `199` | Texto |
| `PREMIUM_PROMO_YEARLY_BRL` | `179` | Texto |
| `PREMIUM_PROMO_UNTIL` | último dia da promoção, por exemplo 30 dias depois de abrir o Premium | Texto |
| `VITE_SELLER_NAME` | seu nome ou razão social | Texto |
| `VITE_SELLER_DOCUMENT` | seu CPF ou CNPJ | Texto |
| `VITE_SELLER_EMAIL` | e-mail de atendimento | Texto |

Depois de mudar variáveis, abra **Implantações** e use **Tentar novamente** na última implantação do ramo, para o site ser montado com elas (as `VITE_*` entram no site na hora da montagem).

**Preço e promoção:** quem decide o valor cobrado é o servidor, com essas variáveis, nunca a página. A promoção vale até o fim do dia `PREMIUM_PROMO_UNTIL` no horário de Brasília e depois o anual volta sozinho a R$ 199. Sem `PREMIUM_PROMO_UNTIL`, não há promoção. Quem já assinou o mensal continua pagando o preço do dia em que assinou.

## O que fica em cada plano

- **Grátis:** corte de barras e chapas, desenho de cada corte, relatório em PDF, ordens e materiais salvos no navegador, sobras ou outros tamanhos digitados dentro do plano, nome das peças e etiquetas, fita de borda e veio, lista para a loja (WhatsApp e planilha) e custo do plano.
- **Premium:** ordens e materiais salvos na nuvem, para abrir em qualquer aparelho, colar medidas do Excel, e a lista de sobras guardadas na conta: o botão "Cortei: atualizar sobras" tira as usadas e guarda as novas, e "Usar sobras guardadas" traz a lista para o plano. Sobras que um navegador guardou antes ficam nele, esperando o Premium. Também o orçamento para o cliente, com nome e telefone da empresa, margem sobre o material e mão de obra (fica guardado só no aparelho).

## Arquivos

- `src/premium/`: telas do Premium (login, assinatura, ordens na nuvem, materiais, colar do Excel)
- `functions/_lib/plans.ts`: planos, preços, promoção e as regras de quem tem Premium (testadas em `src/tests/subscription.test.ts`)
- `functions/api/plans.ts`: preços do dia para a página
- `functions/api/checkout.ts`: cria a assinatura mensal ou o pagamento do anual no Mercado Pago
- `functions/api/mercadopago-webhook.ts`: recebe os avisos do Mercado Pago, confere a assinatura secreta e libera o Premium
- `functions/api/subscription/cancel.ts`: cancelar e desistir com o dinheiro de volta
- `supabase/migrations/20261222000000_premium.sql`: tabelas e regras de acesso
- `supabase/migrations/20261223000000_leftovers.sql`: tabela da lista de sobras (Premium). Já aplicada.
- `supabase/migrations/20261224000000_subscription_v2.sql`: planos, prazo de acesso e pagamentos. Já aplicada.
