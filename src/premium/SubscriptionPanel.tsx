import { Crown, RotateCcw, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { formatDate, formatPrice, usePremium } from './premiumState'

/** "Seu plano" in Conta: where the person sees their Premium, cancels it or gets the money back. */
export function SubscriptionPanel() {
  const premium = usePremium()
  const [confirm, setConfirm] = useState<'cancel' | 'refund' | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const sub = premium.subscription
  const until = formatDate(sub?.access_until)
  const yearly = sub?.plan === 'yearly'
  const ready = premium.configured && !premium.loading

  async function run(refund: boolean) {
    setConfirm(null)
    setBusy(true)
    setMessage(null)
    const result = await premium.cancelSubscription(refund)
    setBusy(false)
    if (result.error) setMessage(result.error)
    else setMessage(result.refunded ? 'Pronto: o dinheiro volta pelo Mercado Pago, no mesmo meio de pagamento. O Premium foi encerrado.' : 'Assinatura cancelada. Não haverá novas cobranças.')
  }

  let lead = 'Plano grátis'
  let hint = premium.configured
    ? `O Premium custa a partir de ${formatPrice(premium.prices.monthly)} por mês e leva suas ordens e materiais para a nuvem.`
    : 'O Premium está chegando: ordens e materiais na nuvem, lista de sobras, colar do Excel e orçamento com a sua empresa.'
  if (ready) {
    switch (premium.display) {
      case 'pending':
        lead = 'Pagamento em confirmação'
        hint = 'O Mercado Pago pode levar alguns minutos para confirmar. Esta tela se atualiza quando você toca em "Já paguei".'
        break
      case 'active':
        lead = yearly ? 'Premium anual' : 'Premium mensal'
        hint = yearly
          ? `Seu acesso vai até ${until}. O plano anual não renova sozinho.`
          : `Próxima cobrança em ${formatDate(sub?.next_payment_date)}, no cartão. Você pode cancelar quando quiser.`
        break
      case 'payment_failed':
        lead = 'Pagamento recusado'
        hint = `O Mercado Pago não conseguiu cobrar o cartão e vai tentar de novo. Troque o cartão no app ou no site do Mercado Pago, em Assinaturas. Seu Premium continua até ${until}.`
        break
      case 'cancelling':
        lead = 'Assinatura cancelada'
        hint = `Não haverá novas cobranças. Você usa o Premium até ${until}.`
        break
      case 'ended':
        lead = 'Premium encerrado'
        hint = 'Suas ordens e materiais na nuvem continuam guardados e voltam quando você assinar de novo.'
        break
    }
  }

  const canCancel = ready && !yearly && (premium.display === 'active' || premium.display === 'payment_failed')

  return (
    <section className="card panel">
      <h2 className="panel__title">
        <Crown size={18} aria-hidden="true" /> Seu plano
      </h2>
      <p className="panel__lead">{lead}</p>
      <p className="panel__hint">{hint}</p>
      <div className="panel__actions">
        {premium.display === 'pending' && (
          <Button variant="secondary" onClick={() => void premium.refreshSubscription()}>
            Já paguei, atualizar
          </Button>
        )}
        {(!premium.isPremium || (yearly && premium.display === 'active')) && premium.display !== 'pending' && (
          <Button variant={premium.isPremium ? 'secondary' : 'primary'} icon={<Crown size={16} />} onClick={premium.openPremium}>
            {premium.isPremium ? 'Renovar por mais um ano' : premium.display === 'ended' ? 'Assinar de novo' : 'Conhecer o Premium'}
          </Button>
        )}
        {canCancel && (
          <Button variant="secondary" icon={<XCircle size={16} />} onClick={() => setConfirm('cancel')} loading={busy} loadingLabel="Cancelando...">
            Cancelar assinatura
          </Button>
        )}
        {ready && premium.canRefund && premium.isPremium && (
          <Button variant="danger-ghost" icon={<RotateCcw size={16} />} onClick={() => setConfirm('refund')} disabled={busy}>
            Desistir e receber o dinheiro de volta
          </Button>
        )}
      </div>
      {ready && premium.canRefund && premium.isPremium && (
        <p className="panel__hint">Você está nos 7 primeiros dias: se desistir agora, recebe todo o valor de volta.</p>
      )}
      {message && (
        <p className="panel__hint" role="status">
          {message}
        </p>
      )}

      <ConfirmDialog
        open={confirm === 'cancel'}
        title="Cancelar a assinatura mensal?"
        description={`Não haverá novas cobranças. Você continua com o Premium até ${until || 'o fim do mês pago'}, e depois suas ordens e materiais na nuvem ficam guardados.`}
        confirmLabel="Cancelar assinatura"
        cancelLabel="Manter"
        destructive
        onConfirm={() => void run(false)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'refund'}
        title="Desistir e receber o dinheiro de volta?"
        description="O Premium acaba agora e todo o valor pago volta pelo Mercado Pago, no mesmo meio de pagamento. No cartão, o estorno pode levar até duas faturas para aparecer."
        confirmLabel="Desistir e receber de volta"
        cancelLabel="Manter o Premium"
        destructive
        onConfirm={() => void run(true)}
        onCancel={() => setConfirm(null)}
      />
    </section>
  )
}
