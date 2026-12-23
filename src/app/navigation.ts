import { useCallback, useEffect, useState } from 'react'

export type Route = 'inicio' | 'cortes' | 'ordens' | 'materiais' | 'conta' | 'termos' | 'privacidade'

export const ROUTES: Route[] = ['inicio', 'cortes', 'ordens', 'materiais', 'conta', 'termos', 'privacidade']

function routeFromHash(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? ''
  return (ROUTES as string[]).includes(name) ? (name as Route) : 'inicio'
}

/** Pages live in the address after "#" (#cortes, #ordens...), so the back button and shared links work everywhere. */
export function useRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState<Route>(() => routeFromHash(window.location.hash))

  useEffect(() => {
    const onChange = () => setRoute(routeFromHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback((next: Route) => {
    if (routeFromHash(window.location.hash) !== next) window.location.hash = next
    setRoute(next)
    window.scrollTo({ top: 0 })
  }, [])

  return [route, navigate]
}

export { routeFromHash }
