import { ArrowRight, Columns3, FolderOpen, LayoutGrid, Settings2 } from 'lucide-react'
import type { Route } from '../app/navigation'
import type { CuttingOrder } from '../domain/cutting/types'
import type { SheetCuttingOrder } from '../domain/sheet-cutting/types'
import { countFilledPlans, type LocalSavedOrder } from '../orders/localOrders'
import type { PlanType } from './CutsPage'

interface HomePageProps {
  orderName: string
  linearOrder: CuttingOrder
  sheetOrder: SheetCuttingOrder
  savedOrders: LocalSavedOrder[]
  onStart: (type: PlanType) => void
  onContinue: () => void
  onOpenOrder: (order: LocalSavedOrder) => void
  onNavigate: (route: Route) => void
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function HomePage({ orderName, linearOrder, sheetOrder, savedOrders, onStart, onContinue, onOpenOrder, onNavigate }: HomePageProps) {
  const linearPlans = countFilledPlans(linearOrder)
  const sheetPlans = countFilledPlans(sheetOrder)
  const barsToBuy = linearOrder.plans.reduce(
    (sum, plan) => sum + (plan.calculationStatus === 'calculated' && plan.result ? plan.result.requiredStockCount : 0),
    0,
  )
  const sheetsToBuy = sheetOrder.plans.reduce(
    (sum, plan) => sum + (plan.calculationStatus === 'calculated' && plan.result ? plan.result.requiredSheetCount : 0),
    0,
  )
  const hasCurrentWork = linearPlans + sheetPlans > 0

  return (
    <div className="page">
      <section className="hero card">
        <p className="hero__eyebrow">Gerador de plano de corte</p>
        <h1 className="hero__title">Saiba quanto material comprar e como cortar cada peça.</h1>
        <p className="hero__text">
          Informe o tamanho da barra ou da chapa e as peças que você precisa. O site calcula o menor número de barras ou chapas e
          desenha cada corte.
        </p>
        <div className="hero__actions">
          <button type="button" className="start-tile" onClick={() => onStart('linear')}>
            <Columns3 size={22} aria-hidden="true" />
            <span>
              <strong>Cortar barras</strong>
              <small>Tubos, perfis, metalon, madeira</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" className="start-tile__arrow" />
          </button>
          <button type="button" className="start-tile" onClick={() => onStart('sheet')}>
            <LayoutGrid size={22} aria-hidden="true" />
            <span>
              <strong>Cortar chapas</strong>
              <small>MDF, compensado, chapa de aço, vidro</small>
            </span>
            <ArrowRight size={18} aria-hidden="true" className="start-tile__arrow" />
          </button>
        </div>
      </section>

      <div className="page-grid">
        <section className="card panel">
          <h2 className="panel__title">Ordem atual</h2>
          {hasCurrentWork ? (
            <>
              <p className="panel__lead">{orderName.trim() || 'Ordem sem nome'}</p>
              <ul className="stat-list">
                <li>
                  <span>Planos de barras</span>
                  <strong>{linearPlans}</strong>
                </li>
                <li>
                  <span>Planos de chapas</span>
                  <strong>{sheetPlans}</strong>
                </li>
                {barsToBuy > 0 && (
                  <li>
                    <span>Barras para comprar</span>
                    <strong>{barsToBuy}</strong>
                  </li>
                )}
                {sheetsToBuy > 0 && (
                  <li>
                    <span>Chapas para comprar</span>
                    <strong>{sheetsToBuy}</strong>
                  </li>
                )}
              </ul>
              <button type="button" className="link-button" onClick={onContinue}>
                Continuar de onde parei <ArrowRight size={16} aria-hidden="true" />
              </button>
            </>
          ) : (
            <p className="panel__empty">Nenhuma peça lançada ainda. Escolha barras ou chapas acima para começar.</p>
          )}
        </section>

        <section className="card panel">
          <div className="panel__header">
            <h2 className="panel__title">Ordens salvas</h2>
            <button type="button" className="link-button" onClick={() => onNavigate('ordens')}>
              Ver todas
            </button>
          </div>
          {savedOrders.length === 0 ? (
            <p className="panel__empty">Quando você tocar em "Salvar ordem", ela aparece aqui para abrir de novo depois.</p>
          ) : (
            <ul className="row-list">
              {savedOrders.slice(0, 3).map((order) => (
                <li key={order.id}>
                  <button type="button" className="row-list__button" onClick={() => onOpenOrder(order)}>
                    <FolderOpen size={16} aria-hidden="true" />
                    <span>
                      <strong>{order.name}</strong>
                      <small>Salva em {formatWhen(order.savedAt)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card panel">
        <h2 className="panel__title">Como funciona</h2>
        <ol className="steps">
          <li>
            <strong>Material:</strong> diga o tamanho da barra ou da chapa e a espessura do corte da serra ou do laser.
          </li>
          <li>
            <strong>Peças:</strong> lance cada medida e a quantidade.
          </li>
          <li>
            <strong>Resultado:</strong> toque em Calcular para ver quantas comprar e o desenho de cada corte, e gere o relatório para
            imprimir ou salvar em PDF.
          </li>
        </ol>
        <button type="button" className="link-button" onClick={() => onNavigate('conta')}>
          <Settings2 size={16} aria-hidden="true" /> Definir medidas padrão em Conta
        </button>
      </section>
    </div>
  )
}
