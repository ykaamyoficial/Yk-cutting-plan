/**
 * Saves a file the app made (backup, spreadsheet). On the site it is a normal download.
 * Inside Claude's preview viewer, plain downloads are blocked, so it asks the viewer's own save window.
 */
type SaveResult = 'saved' | 'declined' | 'failed'

interface ClaudeDownloads {
  save(request: { filename: string; data: string | Blob }): Promise<unknown>
}

function claudeDownloads(): Promise<ClaudeDownloads | null> {
  const claude = (window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } }).claude
  if (typeof claude?.use !== 'function') return Promise.resolve(null)
  return claude.use('downloads').then((value) => (value as ClaudeDownloads | null) ?? null, () => null)
}

let viewerDownloads: Promise<ClaudeDownloads | null> | null = null
/** Ask once, early, so a tap can save without waiting. */
export function prepareFileSaving(): void {
  viewerDownloads ??= claudeDownloads()
}

export async function saveFile(filename: string, data: string, type: string): Promise<SaveResult> {
  prepareFileSaving()
  const viewer = await viewerDownloads
  if (viewer) {
    try {
      await viewer.save({ filename, data })
      return 'saved'
    } catch (error) {
      return (error as { code?: string })?.code === 'declined' ? 'declined' : 'failed'
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([data], { type }))
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    return 'saved'
  } catch {
    return 'failed'
  }
}
