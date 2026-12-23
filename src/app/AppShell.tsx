import { Crown, FolderOpen, House, Layers, Ruler, Scissors, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { IS_PREVIEW } from '../premium/config'
import { usePremium } from '../premium/premiumState'
import type { Route } from './navigation'

const NAV_ITEMS: Array<{ route: Route; label: string; icon: ReactNode }> = [
  { route: 'inicio', label: 'Início', icon: <House size={20} aria-hidden="true" /> },
  { route: 'cortes', label: 'Cortes', icon: <Scissors size={20} aria-hidden="true" /> },
  { route: 'ordens', label: 'Ordens', icon: <FolderOpen size={20} aria-hidden="true" /> },
  { route: 'materiais', label: 'Materiais', icon: <Layers size={20} aria-hidden="true" /> },
  { route: 'conta', label: 'Conta', icon: <UserRound size={20} aria-hidden="true" /> },
]

interface AppShellProps {
  route: Route
  onNavigate: (route: Route) => void
  children: ReactNode
}

/** Site frame: top bar with the tabs on a computer, tab bar at the bottom on a phone. */
export function AppShell({ route, onNavigate, children }: AppShellProps) {
  const premium = usePremium()

  return (
    <div className="site">
      <header className="topbar">
        <div className="topbar__inner">
          <a
            className="topbar__brand"
            href="#inicio"
            onClick={(event) => {
              event.preventDefault()
              onNavigate('inicio')
            }}
          >
            <span className="topbar__logo" aria-hidden="true">
              <Ruler size={18} />
            </span>
            <span>Plano de Corte</span>
          </a>

          <nav className="topbar__nav" aria-label="Seções do site">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.route}
                href={`#${item.route}`}
                className={`topbar__link${route === item.route ? ' topbar__link--active' : ''}`}
                aria-current={route === item.route ? 'page' : undefined}
                onClick={(event) => {
                  event.preventDefault()
                  onNavigate(item.route)
                }}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <button type="button" className="topbar__premium" onClick={premium.openPremium}>
            <Crown size={15} aria-hidden="true" />
            <span>{premium.isPremium ? 'Premium' : 'Seja Premium'}</span>
          </button>
        </div>
      </header>

      {IS_PREVIEW && (
        <div className="preview-banner" role="note">
          Prévia: os cálculos funcionam de verdade. Entrar na conta, nuvem e assinatura só funcionam no site publicado.
        </div>
      )}

      <div className="app-shell">{children}</div>

      <nav className="bottom-nav" aria-label="Seções do site">
        {NAV_ITEMS.map((item) => (
          <a
            key={item.route}
            href={`#${item.route}`}
            className={`bottom-nav__item${route === item.route ? ' bottom-nav__item--active' : ''}`}
            aria-current={route === item.route ? 'page' : undefined}
            onClick={(event) => {
              event.preventDefault()
              onNavigate(item.route)
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}
