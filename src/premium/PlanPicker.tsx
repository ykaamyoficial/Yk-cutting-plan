import { Check, CreditCard } from 'lucide-react'
import { yearlySaving, REFUND_WINDOW_DAYS, type PlanId, type PlanPrices } from '../../functions/_lib/plans'
import { formatDate, formatPrice } from './premiumState'

interface PlanPickerProps {
  prices: PlanPrices
  value: PlanId
  onChange: (plan: PlanId) => void
}

/** The two plans, the yearly saving worked out from the prices, and what the person agrees to before paying. */
export function PlanPicker({ prices, value, onChange }: PlanPickerProps) {
  const saving = yearlySaving(prices)
  const promo = prices.promoUntil !== null && prices.yearly < prices.yearlyRegular
  return (
    <div className="plan-picker">
      <div className="plan-picker__options" role="radiogroup" aria-label="Plano">
        <button type="button" role="radio" aria-checked={value === 'monthly'} className={`plan-option${value === 'monthly' ? ' plan-option--on' : ''}`} onClick={() => onChange('monthly')}>
          <span className="plan-option__name">Mensal</span>
          <span className="plan-option__price">
            {formatPrice(prices.monthly)}
            <small> por mês</small>
          </span>
          <span className="plan-option__note">No cartão, renova todo mês. Cancele quando quiser.</span>
        </button>
        <button type="button" role="radio" aria-checked={value === 'yearly'} className={`plan-option${value === 'yearly' ? ' plan-option--on' : ''}`} onClick={() => onChange('yearly')}>
          <span className="plan-option__name">
            Anual {saving.amount > 0 && <span className="plan-option__badge">Economize {formatPrice(saving.amount)}</span>}
          </span>
          <span className="plan-option__price">
            {promo && <s className="plan-option__old">{formatPrice(prices.yearlyRegular)}</s>} {formatPrice(prices.yearly)}
            <small> por ano</small>
          </span>
          <span className="plan-option__note">
            {promo ? `Preço de lançamento até ${formatDate(prices.promoUntil)}. ` : ''}
            Cartão à vista ou Pix, pago uma vez. Não renova sozinho.
          </span>
        </button>
      </div>
      <div className="plan-picker__summary">
        <p className="plan-picker__summary-title">Antes de pagar</p>
        <ul>
          {value === 'monthly' ? (
            <>
              <li>
                <CreditCard size={14} aria-hidden="true" /> {formatPrice(prices.monthly)} no cartão hoje e a cada mês, até você cancelar.
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Você cancela em Conta, a qualquer hora, e usa até o fim do mês pago.
              </li>
            </>
          ) : (
            <>
              <li>
                <CreditCard size={14} aria-hidden="true" /> {formatPrice(prices.yearly)} uma vez só, no cartão à vista ou no Pix: 12 meses de Premium.
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Não há cobrança automática no ano seguinte. Para continuar, você paga de novo.
              </li>
            </>
          )}
          <li>
            <Check size={14} aria-hidden="true" /> Nos {REFUND_WINDOW_DAYS} primeiros dias, você desiste em Conta e recebe todo o dinheiro de volta.
          </li>
        </ul>
        <p className="plan-picker__terms">
          Ao continuar, você concorda com os <a href="#termos">Termos de uso</a> e a <a href="#privacidade">Política de privacidade</a>. O pagamento é
          feito na página do Mercado Pago.
        </p>
      </div>
    </div>
  )
}
