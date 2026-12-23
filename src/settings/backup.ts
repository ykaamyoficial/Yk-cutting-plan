const PREFIX = 'plano-de-corte:v1:'

export interface BackupFile {
  app: 'plano-de-corte'
  version: 1
  exportedAt: string
  data: Record<string, unknown>
}

/** Everything this site keeps in the browser, as one file the person can download. */
export function createBackup(now: Date): BackupFile {
  const data: Record<string, unknown> = {}
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index)
    if (!key || !key.startsWith(PREFIX)) continue
    try {
      data[key.slice(PREFIX.length)] = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    } catch {
      // A value that isn't JSON isn't ours: skip it.
    }
  }
  return { app: 'plano-de-corte', version: 1, exportedAt: now.toISOString(), data }
}

export function parseBackup(text: string): BackupFile | null {
  try {
    const parsed = JSON.parse(text) as Partial<BackupFile>
    if (parsed.app !== 'plano-de-corte' || parsed.version !== 1) return null
    if (typeof parsed.data !== 'object' || parsed.data === null || Array.isArray(parsed.data)) return null
    const keys = Object.keys(parsed.data)
    if (!keys.every((key) => /^[a-z-]{1,40}$/.test(key))) return null
    return parsed as BackupFile
  } catch {
    return null
  }
}

/** Replaces this browser's data with the backup's. The page must reload afterwards. */
export function restoreBackup(backup: BackupFile): void {
  clearLocalData()
  for (const [key, value] of Object.entries(backup.data)) {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value))
  }
}

export function clearLocalData(): void {
  const keys: string[] = []
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index)
    if (key && key.startsWith(PREFIX)) keys.push(key)
  }
  keys.forEach((key) => window.localStorage.removeItem(key))
}
