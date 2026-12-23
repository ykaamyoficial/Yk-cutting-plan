import { DEFAULT_PRICES, REFUND_WINDOW_DAYS } from '../../functions/_lib/plans'
import { formatPrice, usePremium } from '../premium/premiumState'
import { PageHeader } from './PageHeader'

/**
 * RASCUNHO dos Termos de uso e da Política de privacidade. Henrique revisa e completa os dados
 * entre colchetes antes de ligar a cobrança. Não é orientação jurídica.
 */
const SELLER = {
  name: (import.meta.env.VITE_SELLER_NAME as string | undefined) || '[seu nome ou razão social]',
  document: (import.meta.env.VITE_SELLER_DOCUMENT as string | undefined) || '[CPF ou CNPJ]',
  email: (import.meta.env.VITE_SELLER_EMAIL as string | undefined) || '[e-mail de atendimento]',
}

export function LegalPage({ kind }: { kind: 'termos' | 'privacidade' }) {
  const premium = usePremium()
  const prices = premium.configured ? premium.prices : DEFAULT_PRICES
  return (
    <>
      <PageHeader title={kind === 'termos' ? 'Termos de uso' : 'Política de privacidade'} />
      <article className="card panel legal">
        <p className="legal__draft">Rascunho para revisão. Os dados entre colchetes ainda precisam ser preenchidos.</p>
        {kind === 'termos' ? <Terms monthly={prices.monthly} yearly={prices.yearly} /> : <Privacy />}
        <p className="legal__updated">Última atualização: [data da publicação]</p>
      </article>
    </>
  )
}

function Terms({ monthly, yearly }: { monthly: number; yearly: number }) {
  return (
    <>
      <h2>1. Quem oferece</h2>
      <p>
        O Plano de Corte é oferecido por {SELLER.name}, {SELLER.document}. Atendimento, dúvidas, reclamações e cancelamento: {SELLER.email} ou pela
        página Conta do próprio site.
      </p>
      <h2>2. O que é grátis e o que é Premium</h2>
      <p>
        A versão grátis calcula planos de barras e chapas, mostra os desenhos, gera relatório, etiquetas, lista para a loja e custo, e guarda tudo
        no seu aparelho. O Premium acrescenta ordens e materiais na nuvem, a lista de sobras guardadas, colar medidas do Excel e o orçamento com o
        nome da sua empresa.
      </p>
      <h2>3. Preços e pagamento</h2>
      <p>
        Premium mensal: {formatPrice(monthly)} por mês, no cartão de crédito, cobrado no dia da assinatura e a cada mês, até você cancelar.
        Premium anual: {formatPrice(yearly)}, pago uma vez no cartão à vista ou no Pix, vale 12 meses e não renova sozinho. Os pagamentos são
        processados pelo Mercado Pago; o Plano de Corte não recebe nem guarda os dados do seu cartão. Preços promocionais valem até a data
        informada na oferta.
      </p>
      <h2>4. Direito de desistir em {REFUND_WINDOW_DAYS} dias</h2>
      <p>
        Nos {REFUND_WINDOW_DAYS} primeiros dias depois do pagamento, você pode desistir em Conta, no botão "Desistir e receber o dinheiro de volta",
        e recebe todo o valor pago (Código de Defesa do Consumidor, art. 49). Confirmamos o pedido na hora e pedimos o estorno ao Mercado Pago; no
        cartão, ele pode levar até duas faturas para aparecer.
      </p>
      <h2>5. Cancelamento</h2>
      <p>
        O plano mensal pode ser cancelado a qualquer hora em Conta. Não há multa nem novas cobranças, e você usa o Premium até o fim do mês já pago.
        Depois dos {REFUND_WINDOW_DAYS} dias, não devolvemos parte de um período já pago.
      </p>
      <h2>6. Pagamento recusado</h2>
      <p>
        Se a cobrança mensal for recusada, o Mercado Pago tenta de novo. O Premium continua até o fim do período pago, mais 3 dias. Depois disso ele
        é suspenso até o pagamento, e seus dados continuam guardados.
      </p>
      <h2>7. Seus dados e o resultado dos cálculos</h2>
      <p>
        As medidas, ordens e materiais são seus. Os planos de corte são uma sugestão calculada por computador: confira as medidas antes de cortar. O
        Plano de Corte não responde por material perdido por medida digitada errada ou por diferença entre o plano e o corte feito.
      </p>
      <h2>8. Mudanças</h2>
      <p>
        Se o preço mudar, avisamos antes da próxima cobrança, e você pode cancelar sem custo. Estes termos podem ser atualizados; a versão em vigor
        fica sempre nesta página.
      </p>
      <h2>9. Foro</h2>
      <p>Fica eleito o foro do domicílio do consumidor.</p>
    </>
  )
}

function Privacy() {
  return (
    <>
      <h2>1. Quem cuida dos dados</h2>
      <p>
        {SELLER.name}, {SELLER.document}, é o controlador dos dados tratados pelo Plano de Corte (Lei 13.709/2018, LGPD). Contato para assuntos de
        privacidade: {SELLER.email}.
      </p>
      <h2>2. O que coletamos</h2>
      <ul>
        <li>Na versão grátis: nada sai do seu aparelho. Medidas, ordens, materiais e configurações ficam no navegador.</li>
        <li>No Premium: seu e-mail (para entrar), as ordens, materiais e sobras que você salva na nuvem, e a situação da sua assinatura.</li>
        <li>Pagamento: o Mercado Pago nos informa se o pagamento foi aprovado, o valor e a data. Os dados do cartão ficam só com o Mercado Pago.</li>
      </ul>
      <h2>3. Para que usamos</h2>
      <p>Para você entrar na conta, guardar e abrir seus dados em qualquer aparelho, liberar o Premium, cobrar e devolver pagamentos, e responder ao seu atendimento.</p>
      <h2>4. Com quem compartilhamos</h2>
      <ul>
        <li>Supabase: guarda a conta e os dados da nuvem.</li>
        <li>Mercado Pago: processa os pagamentos.</li>
        <li>Cloudflare: hospeda o site.</li>
      </ul>
      <p>Não vendemos seus dados e não usamos para propaganda de terceiros.</p>
      <h2>5. Por quanto tempo</h2>
      <p>
        Enquanto sua conta existir. Os registros de pagamento ficam pelo prazo exigido pela lei fiscal. Você pode pedir a exclusão da conta e dos dados
        pelo e-mail acima.
      </p>
      <h2>6. Seus direitos</h2>
      <p>Você pode pedir acesso, correção, cópia ou exclusão dos seus dados, e tirar dúvidas sobre o uso deles, pelo e-mail acima.</p>
    </>
  )
}
