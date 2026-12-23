import { createContext, useContext } from 'react'

export type ThemePreference = 'auto' | 'light' | 'dark'

export interface Settings {
  /** Default bar length for a new linear plan, in mm (null = leave empty). */
  defaultStockLengthMm: number | null
  /** Default saw/blade width for new plans, in mm. */
  defaultKerfMm: number | null
  defaultSheetWidthMm: number | null
  defaultSheetLengthMm: number | null
  /** Default edge margin for new sheet plans, in mm (null = no margin). */
  defaultSheetEdgeMarginMm: number | null
  defaultAllowRotation: boolean
  /** Shown at the top of every report. */
  companyName: string
  /** Phone or WhatsApp shown on quotes. */
  companyPhone: string
  theme: ThemePreference
  /** Shortest leftover worth keeping, in mm (for sheets: the shorter side). */
  minLeftoverMm: number
}

export const DEFAULT_SETTINGS: Settings = {
  defaultStockLengthMm: null,
  defaultKerfMm: null,
  defaultSheetWidthMm: null,
  defaultSheetLengthMm: null,
  defaultSheetEdgeMarginMm: null,
  defaultAllowRotation: true,
  companyName: '',
  companyPhone: '',
  theme: 'auto',
  minLeftoverMm: 300,
}

export const SETTINGS_STORAGE_KEY = 'plano-de-corte:v1:settings'

function isNumberOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0)
}

/** Keeps only valid fields from whatever was stored, falling back to the defaults. */
export function normalizeSettings(value: unknown): Settings {
  const stored = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof Settings, unknown>>
  return {
    defaultStockLengthMm: isNumberOrNull(stored.defaultStockLengthMm) ? stored.defaultStockLengthMm : null,
    defaultKerfMm: isNumberOrNull(stored.defaultKerfMm) ? stored.defaultKerfMm : null,
    defaultSheetWidthMm: isNumberOrNull(stored.defaultSheetWidthMm) ? stored.defaultSheetWidthMm : null,
    defaultSheetLengthMm: isNumberOrNull(stored.defaultSheetLengthMm) ? stored.defaultSheetLengthMm : null,
    defaultSheetEdgeMarginMm: isNumberOrNull(stored.defaultSheetEdgeMarginMm) ? stored.defaultSheetEdgeMarginMm : null,
    defaultAllowRotation: typeof stored.defaultAllowRotation === 'boolean' ? stored.defaultAllowRotation : true,
    companyName: typeof stored.companyName === 'string' ? stored.companyName.slice(0, 80) : '',
    companyPhone: typeof stored.companyPhone === 'string' ? stored.companyPhone.slice(0, 40) : '',
    theme: stored.theme === 'light' || stored.theme === 'dark' || stored.theme === 'auto' ? stored.theme : 'auto',
    minLeftoverMm:
      typeof stored.minLeftoverMm === 'number' && Number.isInteger(stored.minLeftoverMm) && stored.minLeftoverMm > 0
        ? stored.minLeftoverMm
        : 300,
  }
}

/** Reads the settings straight from the browser. Used when a new plan is created. */
export function readSettings(): Settings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    return raw === null ? DEFAULT_SETTINGS : normalizeSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function writeSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage blocked: settings last until the page is closed.
  }
}

export interface SettingsState {
  settings: Settings
  updateSettings: (partial: Partial<Settings>) => void
}

export const SettingsContext = createContext<SettingsState | null>(null)

export function useSettings(): SettingsState {
  const value = useContext(SettingsContext)
  if (!value) throw new Error('useSettings precisa estar dentro de <SettingsProvider>.')
  return value
}
