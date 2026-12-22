import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

const STORAGE_PREFIX = 'plano-de-corte:v1:'

function readStored<T>(key: string, isValid: (value: unknown) => value is T): T | undefined {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key)
    if (raw === null) return undefined
    const parsed: unknown = JSON.parse(raw)
    return isValid(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * useState that is also saved in the browser (localStorage), so refreshing the
 * page or closing the tab doesn't throw away the user's work. A stored value that
 * fails `isValid` (old format, hand-edited, corrupted) is ignored and the initial
 * value is used instead.
 */
export function usePersistentState<T>(
  key: string,
  initial: () => T,
  isValid: (value: unknown) => value is T,
): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => readStored(key, isValid) ?? initial())

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(state))
    } catch {
      // Storage full or blocked (private mode): the app keeps working, just without saving.
    }
  }, [key, state])

  return [state, setState]
}

export function isOrderLike(value: unknown): value is { id: string; name: string; plans: unknown[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { id?: unknown }).id === 'string' &&
    Array.isArray((value as { plans?: unknown }).plans) &&
    (value as { plans: unknown[] }).plans.every(
      (plan) => typeof plan === 'object' && plan !== null && Array.isArray((plan as { items?: unknown }).items),
    )
  )
}
