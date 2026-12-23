import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  /** Keeps the title and the actions on one line on a phone too. */
  inline?: boolean
}

export function PageHeader({ title, subtitle, actions, inline = false }: PageHeaderProps) {
  return (
    <header className={inline ? 'page-header page-header--inline' : 'page-header'}>
      <div>
        <h1 className="page-header__title">{title}</h1>
        {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  )
}
