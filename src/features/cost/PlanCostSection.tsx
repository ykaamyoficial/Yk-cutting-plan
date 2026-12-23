import { NumberField } from '../../components/ui/NumberField'
import { formatMetres } from '../sheet-cutting/sheetItemInfo'
import { formatMoney, type PlanCost, type PlanPrices } from './planCost'

interface PlanCostSectionProps {
  kind: 'sheet' | 'linear'
  prices: PlanPrices | undefined
  cost: PlanCost | null
  calculated: boolean
  onChange: (prices: PlanPrices) => void
}

/** Prices for the plan and, once calculated, what it costs. Free. */
export function PlanCostSection({ kind, prices, cost, calculated, onChange }: PlanCostSectionProps) {
  const current: PlanPrices = prices ?? { stockPrice: null }
  const unit = kind === 'sheet' ? 'chapa' : 'barra'
  return (
    <details className="plan-section plan-section--details" open={cost !== null || undefined}>
      <summary className="plan-section__title">
        Custo
        {cost && <span className="plan-section__count plan-section__count--money">{formatMoney(cost.total)}</span>}
      </summary>
      <div className="cost-fields">
        <NumberField label={`Preço da ${unit} inteira`} unit="R$" min={0} decimal placeholder="Ex.: 289,90" value={current.stockPrice} onChange={(stockPrice) => onChange({ ...current, stockPrice })} />
        {kind === 'sheet' && (
          <NumberField
            label="Fita de borda, por metro"
            unit="R$"
            min={0}
            decimal
            placeholder="Ex.: 1,20"
            value={current.tapePricePerMetre ?? null}
            onChange={(tapePricePerMetre) => onChange({ ...current, tapePricePerMetre })}
          />
        )}
        <NumberField
          label="Corte e outros custos"
          unit="R$"
          min={0}
          decimal
          placeholder="Ex.: 60"
          value={current.otherCost ?? null}
          onChange={(otherCost) => onChange({ ...current, otherCost })}
        />
      </div>
      {cost ? (
        <div className="cost-summary">
          <dl className="cost-summary__lines">
            {cost.stock.map((line) => (
              <div key={line.label}>
                <dt>
                  {line.quantity} × {line.label.toLowerCase()}
                </dt>
                <dd>{formatMoney(line.total)}</dd>
              </div>
            ))}
            {cost.tapeTotal > 0 && (
              <div>
                <dt>Fita, {formatMetres(cost.tapeMetres)}</dt>
                <dd>{formatMoney(cost.tapeTotal)}</dd>
              </div>
            )}
            {cost.otherTotal > 0 && (
              <div>
                <dt>Corte e outros</dt>
                <dd>{formatMoney(cost.otherTotal)}</dd>
              </div>
            )}
            <div className="cost-summary__total">
              <dt>Total</dt>
              <dd>{formatMoney(cost.total)}</dd>
            </div>
          </dl>
          <p className="cost-summary__note">
            {formatMoney(cost.wasteTotal)} do material vira sobra ou pó de serra.
            {cost.leftoversUsed > 0 && ` As ${cost.leftoversUsed} sobras usadas não entram no custo.`}
            {cost.stock.length > 1 && ` Outros tamanhos pelo preço proporcional ao da ${unit} principal.`}
          </p>
        </div>
      ) : (
        <p className="cost-summary__note">{calculated ? `Digite o preço da ${unit} para ver o custo.` : 'O custo aparece depois de calcular.'}</p>
      )}
    </details>
  )
}
