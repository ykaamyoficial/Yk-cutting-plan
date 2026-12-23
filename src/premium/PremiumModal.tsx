import { Check, Crown, Mail, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { IconButton } from '../components/ui/IconButton'
import { Modal } from '../components/ui/Modal'
import { IS_PREVIEW, MP_PUBLIC_KEY } from './config'
import { CardForm } from './CardForm'
import { PlanPicker } from './PlanPicker'
import { formatDate, formatPrice, usePremium, type PlanId } from './premiumState'


const FREE_FEATURES = [
  'Corte de barras e de chapas',
  'Desenho de cada corte',
  'Relatório para imprimir ou salvar em PDF',
  'Ordens e materiais salvos neste aparelho',
  'Sobras e outros tamanhos digitados no plano',
  'Nome das peças, etiquetas, fita de borda e veio',
  'Lista para a loja e custo do plano',
]

const PREMIUM_FEATURES = [
  'Tudo da versão grátis',
  'Ordens salvas na nuvem, para abrir em qualquer aparelho',
  'Materiais na nuvem, em qualquer aparelho',
  'Lista de sobras guardadas, que se atualiza quando você corta',
  'Colar as medidas direto do Excel',
  'Orçamento para o cliente com o nome da sua empresa',
]

interface PremiumModalProps {
  open: boolean
  onClose: () => void
}

export function PremiumModal({ open, onClose }: PremiumModalProps) {
  const premium = usePremium()
  const [email, setEmail] = useState('')
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [plan, setPlan] = useState<PlanId>('yearly')

  // The links to the terms open their page: close this window so it shows.
  useEffect(() => {
    if (!open) return
    window.addEventListener('hashchange', onClose)
    return () => window.removeEventListener('hashchange', onClose)
  }, [open, onClose])

  async function handleSendLink(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await premium.sendLoginLink(email.trim())
    setBusy(false)
    if (result.error) setError(result.error)
    else setLinkSentTo(email.trim())
  }

  async function handleSubscribe() {
    setBusy(true)
    setError(null)
    const result = await premium.startCheckout(plan)
    setBusy(false)
    if (result.error) setError(result.error)
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="premium-title" variant="dialog">
      <div className="premium-modal">
        <div className="premium-modal__top">
          <h2 id="premium-title" className="premium-modal__title">
            <Crown size={20} aria-hidden="true" /> Plano de Corte Premium
          </h2>
          <IconButton icon={<X size={18} />} label="Fechar" onClick={onClose} />
        </div>

        <div className="premium-plans">
          <div className="premium-plan">
            <p className="premium-plan__name">Grátis</p>
            <ul>
              {FREE_FEATURES.map((feature) => (
                <li key={feature}>
                  <Check size={14} aria-hidden="true" /> {feature}
                </li>
              ))}
            </ul>
          </div>
          <div className="premium-plan premium-plan--highlight">
            <p className="premium-plan__name">
              {premium.configured ? `Premium · a partir de ${formatPrice(premium.prices.monthly)} por mês` : 'Premium · em breve'}
            </p>
            <ul>
              {PREMIUM_FEATURES.map((feature) => (
                <li key={feature}>
                  <Check size={14} aria-hidden="true" /> {feature}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {!premium.configured && (
          <p className="premium-modal__note">
            {IS_PREVIEW
              ? 'Esta é uma prévia: entrar na conta e assinar só funcionam no site publicado. Tudo da versão grátis funciona aqui.'
              : 'O Premium está chegando. Por enquanto, tudo da versão grátis continua liberado.'}
          </p>
        )}

        {premium.configured && premium.loading && <p className="premium-modal__note">Carregando sua conta...</p>}

        {premium.configured && !premium.loading && !premium.email && (
          linkSentTo ? (
            <p className="premium-modal__note">
              Enviei um link de acesso para <strong>{linkSentTo}</strong>. Abra o e-mail neste aparelho e clique no link para
              entrar.
            </p>
          ) : (
            <form className="premium-modal__form" onSubmit={handleSendLink}>
              <label className="field" htmlFor="premium-email">
                <span className="field__label">Seu e-mail</span>
                <div className="form-control-wrapper">
                  <input
                    id="premium-email"
                    type="email"
                    required
                    autoComplete="email"
                    className="form-control"
                    placeholder="voce@empresa.com.br"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
              </label>
              <Button type="submit" variant="primary" icon={<Mail size={16} />} loading={busy} loadingLabel="Enviando...">
                Receber link de acesso
              </Button>
              <p className="premium-modal__hint">Sem senha: você entra pelo link que chega no seu e-mail.</p>
            </form>
          )
        )}

        {premium.configured && !premium.loading && premium.email && !premium.isPremium && (
          <div className="premium-modal__account">
            <p className="premium-modal__note">
              Você entrou como <strong>{premium.email}</strong>.
              {premium.display === 'pending' && ' Se você já pagou, a confirmação do Mercado Pago pode levar alguns minutos.'}
              {premium.display === 'ended' && ' Seu Premium terminou. Suas ordens e materiais na nuvem continuam guardados e voltam quando você assinar de novo.'}
            </p>
            <PlanPicker prices={premium.prices} value={plan} onChange={setPlan} />
            {plan === 'monthly' && MP_PUBLIC_KEY && premium.display !== 'pending' && (
              <CardForm
                amount={premium.prices.monthly}
                onToken={async (token) => {
                  const result = await premium.subscribeWithCard(token)
                  return result.error
                }}
              />
            )}
            <div className="premium-modal__actions">
              {!(plan === 'monthly' && MP_PUBLIC_KEY) && (
                <Button variant="primary" icon={<Crown size={16} />} onClick={handleSubscribe} loading={busy} loadingLabel="Abrindo...">
                  {plan === 'monthly' ? `Assinar por ${formatPrice(premium.prices.monthly)} por mês` : `Pagar ${formatPrice(premium.prices.yearly)} pelo ano`}
                </Button>
              )}
              {premium.display === 'pending' && (
                <Button variant="secondary" onClick={() => void premium.refreshSubscription()}>
                  Já paguei, atualizar
                </Button>
              )}
              <Button variant="ghost" onClick={() => void premium.signOut()}>
                Sair
              </Button>
            </div>
          </div>
        )}

        {premium.configured && !premium.loading && premium.isPremium && (
          <div className="premium-modal__account">
            <p className="premium-modal__note">
              Você é Premium, entrou como <strong>{premium.email}</strong>.
              {premium.subscription?.access_until && ` Seu acesso vai até ${formatDate(premium.subscription.access_until)}.`} Para ver ou cancelar, abra
              Conta.
            </p>
            <div className="premium-modal__actions">
              <Button variant="ghost" onClick={() => void premium.signOut()}>
                Sair
              </Button>
            </div>
          </div>
        )}

        {error && <p className="field-error">{error}</p>}
      </div>
    </Modal>
  )
}
