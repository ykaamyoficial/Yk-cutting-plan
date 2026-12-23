import { saveFile } from '../shared/saveFile'
import { Download, LogOut, Trash2, Upload, UserRound } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { NumberField } from '../components/ui/NumberField'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { Switch } from '../components/ui/Switch'
import { IS_PREVIEW } from '../premium/config'
import { usePremium } from '../premium/premiumState'
import { SubscriptionPanel } from '../premium/SubscriptionPanel'
import { clearLocalData, createBackup, parseBackup, restoreBackup } from '../settings/backup'
import { useSettings, type ThemePreference } from '../settings/settings'
import { PageHeader } from './PageHeader'

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'auto', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
]


export function AccountPage({ savedOrderCount }: { savedOrderCount: number }) {
  const premium = usePremium()
  const { settings, updateSettings } = useSettings()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dataMessage, setDataMessage] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)

  async function handleExport() {
    const result = await saveFile(
      `plano-de-corte-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(createBackup(new Date()), null, 2),
      'application/json',
    )
    if (result === 'saved') setDataMessage('Cópia baixada. Guarde o arquivo para restaurar em outro aparelho.')
    else if (result === 'failed') setDataMessage('Não consegui gerar o arquivo neste navegador.')
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const backup = parseBackup(await file.text())
    if (!backup) {
      setDataMessage('Esse arquivo não é uma cópia do Plano de Corte.')
      return
    }
    try {
      restoreBackup(backup)
      window.location.reload()
    } catch {
      setDataMessage('Não consegui restaurar a cópia neste navegador.')
    }
  }


  return (
    <div className="page">
      <PageHeader title="Conta" subtitle="Seu acesso, seu plano e como o site trabalha para você." />

      <div className="page-grid">
        <section className="card panel">
          <h2 className="panel__title">
            <UserRound size={18} aria-hidden="true" /> Perfil
          </h2>
          {!premium.configured ? (
            <p className="panel__hint">
              {IS_PREVIEW
                ? 'Esta é uma prévia: entrar na conta só funciona no site publicado. Lá você entra com o seu e-mail, sem senha.'
                : 'As contas ainda não estão ligadas neste site. Tudo da versão grátis funciona sem conta.'}
            </p>
          ) : premium.loading ? (
            <p className="panel__hint">Carregando sua conta...</p>
          ) : premium.email ? (
            <>
              <div className="account-who">
                <span className="account-who__avatar" aria-hidden="true">
                  {(premium.displayName ?? premium.email).trim().charAt(0).toUpperCase()}
                </span>
                <div>
                  {premium.displayName && <p className="account-who__name">{premium.displayName}</p>}
                  <p className={premium.displayName ? 'account-who__how' : 'account-who__name'}>{premium.email}</p>
                  <p className="account-who__how">
                    {premium.signInMethod === 'google' ? 'Entrou com o Google' : premium.signInMethod === 'email' ? 'Entrou com código por e-mail' : 'Conta conectada'}
                  </p>
                </div>
              </div>
              <p className="panel__hint">
                As ordens e materiais deste aparelho continuam aqui, com ou sem conta.
                {premium.isPremium ? ' Para guardar uma ordem na nuvem, abra Ordens e toque em Na nuvem.' : ' Com o Premium, você também guarda na nuvem e abre em qualquer aparelho.'}
              </p>
              <div className="panel__actions">
                <Button variant="secondary" icon={<LogOut size={16} />} onClick={() => setConfirmSignOut(true)}>
                  Sair da conta
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="panel__hint">
                Entre com o Google ou com um código no e-mail, sem senha. Suas ordens deste aparelho continuam aqui quando você entra.
              </p>
              <div className="panel__actions">
                <Button variant="primary" icon={<UserRound size={16} />} onClick={premium.openPremium}>
                  Entrar ou criar conta
                </Button>
              </div>
            </>
          )}
        </section>

        <SubscriptionPanel />
      </div>

      <section className="card panel">
        <h2 className="panel__title">Medidas padrão</h2>
        <p className="panel__hint">Valem para os próximos planos que você criar. Os planos que já existem não mudam.</p>
        <div className="settings-grid">
          <NumberField
            label="Comprimento da barra"
            unit="mm"
            placeholder="Ex.: 6000"
            value={settings.defaultStockLengthMm}
            onChange={(value) => updateSettings({ defaultStockLengthMm: value })}
            min={1}
          />
          <NumberField
            label="Espessura do corte"
            unit="mm"
            placeholder="Ex.: 3"
            value={settings.defaultKerfMm}
            onChange={(value) => updateSettings({ defaultKerfMm: value })}
            min={0}
          />
          <NumberField
            label="Largura da chapa"
            unit="mm"
            placeholder="Ex.: 1830"
            value={settings.defaultSheetWidthMm}
            onChange={(value) => updateSettings({ defaultSheetWidthMm: value })}
            min={1}
          />
          <NumberField
            label="Comprimento da chapa"
            unit="mm"
            placeholder="Ex.: 2750"
            value={settings.defaultSheetLengthMm}
            onChange={(value) => updateSettings({ defaultSheetLengthMm: value })}
            min={1}
          />
          <NumberField
            label="Margem nas bordas da chapa"
            unit="mm"
            placeholder="Ex.: 10"
            value={settings.defaultSheetEdgeMarginMm}
            onChange={(value) => updateSettings({ defaultSheetEdgeMarginMm: value })}
            min={0}
          />
          <NumberField
            id="min-leftover"
            label="Sobra mínima para guardar"
            unit="mm"
            placeholder="300"
            value={settings.minLeftoverMm}
            onChange={(value) => updateSettings({ minLeftoverMm: value !== null && value > 0 ? Math.round(value) : 300 })}
            min={1}
          />
        </div>
        <Switch
          id="default-rotation"
          label="Permitir girar as peças nas chapas"
          checked={settings.defaultAllowRotation}
          onChange={(value) => updateSettings({ defaultAllowRotation: value })}
        />
      </section>

      <div className="page-grid">
        <section className="card panel">
          <h2 className="panel__title">Relatório e orçamento</h2>
          <label className="field" htmlFor="company-name">
            <span className="field__label">Nome da empresa no topo do relatório</span>
            <div className="form-control-wrapper">
              <input
                id="company-name"
                className="form-control"
                placeholder="Ex.: Serralheria Silva"
                maxLength={80}
                value={settings.companyName}
                onChange={(event) => updateSettings({ companyName: event.target.value })}
              />
            </div>
          </label>
          <label className="field" htmlFor="company-phone">
            <span className="field__label">Telefone ou WhatsApp no orçamento</span>
            <div className="form-control-wrapper">
              <input
                id="company-phone"
                className="form-control"
                inputMode="tel"
                placeholder="Ex.: (62) 99999-0000"
                maxLength={40}
                value={settings.companyPhone}
                onChange={(event) => updateSettings({ companyPhone: event.target.value })}
              />
            </div>
          </label>
        </section>

        <section className="card panel">
          <h2 className="panel__title">Aparência</h2>
          <p className="panel__hint">Automático segue o tema do seu celular ou computador.</p>
          <SegmentedControl
            value={settings.theme}
            options={THEME_OPTIONS}
            onChange={(value) => updateSettings({ theme: value })}
            ariaLabel="Tema"
          />
        </section>
      </div>

      <section className="card panel">
        <h2 className="panel__title">Seus dados neste aparelho</h2>
        <p className="panel__hint">
          A ordem aberta, as {savedOrderCount} {savedOrderCount === 1 ? 'ordem salva' : 'ordens salvas'}, os materiais e as configurações ficam
          neste navegador. Baixe uma cópia para passar para outro aparelho.
          {IS_PREVIEW && ' Nesta prévia o navegador não deixa baixar arquivos, então "Baixar cópia" só funciona no site publicado.'}
        </p>
        <div className="panel__actions">
          <Button variant="secondary" icon={<Download size={16} />} onClick={handleExport}>
            Baixar cópia
          </Button>
          <Button variant="secondary" icon={<Upload size={16} />} onClick={() => fileInputRef.current?.click()}>
            Restaurar cópia
          </Button>
          <Button variant="danger-ghost" icon={<Trash2 size={16} />} onClick={() => setConfirmClear(true)}>
            Apagar dados deste aparelho
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => void handleImport(event)}
        />
        {dataMessage && (
          <p className="panel__hint" role="status">
            {dataMessage}
          </p>
        )}
      </section>

      <section className="card panel">
        <h2 className="panel__title">Ajuda</h2>
        <div className="faq">
          <details>
            <summary>O que é a espessura do corte?</summary>
            <p>É o material que a serra, o disco ou o laser come em cada corte. Serra fita costuma ser 2 a 3 mm, laser fica perto de 0.</p>
          </details>
          <details>
            <summary>O resultado é o mínimo possível de barras?</summary>
            <p>
              Na maioria dos planos, sim. Em planos muito grandes, o site avisa embaixo do resultado quando mostra o melhor plano que
              encontrou dentro do tempo de cálculo.
            </p>
          </details>
          <details>
            <summary>Como salvo em PDF?</summary>
            <p>Em Cortes, toque em Gerar relatório e depois em Imprimir. No celular, escolha "Salvar como PDF" como impressora.</p>
          </details>
          <details>
            <summary>Perco meu trabalho se fechar a página?</summary>
            <p>Não. A ordem aberta fica salva neste navegador. Só some se você apagar os dados do navegador ou tocar em Nova ordem.</p>
          </details>
        </div>
      </section>

      <nav className="legal-links" aria-label="Documentos">
        <a href="#termos">Termos de uso</a>
        <a href="#privacidade">Política de privacidade</a>
      </nav>

      <ConfirmDialog
        open={confirmClear}
        title="Apagar os dados deste aparelho?"
        description="A ordem aberta, as ordens e os materiais salvos aqui e as configurações serão apagados deste navegador. O que estiver na nuvem não muda."
        confirmLabel="Apagar tudo"
        destructive
        onConfirm={() => {
          clearLocalData()
          window.location.reload()
        }}
        onCancel={() => setConfirmClear(false)}
      />
      <ConfirmDialog
        open={confirmSignOut}
        title="Sair da conta?"
        description="As ordens e os materiais salvos neste aparelho continuam aqui. O que está na nuvem fica guardado e volta quando você entrar de novo."
        confirmLabel="Sair"
        onConfirm={() => {
          setConfirmSignOut(false)
          void premium.signOut()
        }}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  )
}
