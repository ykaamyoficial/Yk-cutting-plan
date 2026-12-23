import { KeyRound, Mail } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { normalizeCode, RESEND_WAIT_SECONDS } from './auth'
import { usePremium } from './premiumState'

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

/**
 * Enter or create an account, built for the phone: Google first (one tap, no e-mail to wait for),
 * then a code by e-mail that is typed on the site (works even when the mail opens in another app).
 * Only the ways that are switched on show.
 */
export function SignInPanel() {
  const premium = usePremium()
  const { providers } = premium
  const [email, setEmail] = useState('')
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'google' | 'send' | 'verify' | null>(null)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => setWait((left) => left - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  async function sendCode(target: string) {
    setBusy('send')
    setError(null)
    const result = await premium.sendCode(target)
    setBusy(null)
    if (result.error) {
      setError(result.error)
      return
    }
    setCodeSentTo(target)
    setCode('')
    setWait(RESEND_WAIT_SECONDS)
  }

  async function handleEmail(event: FormEvent) {
    event.preventDefault()
    premium.clearAuthNotice()
    await sendCode(email.trim().toLowerCase())
  }

  async function handleVerify(event: FormEvent) {
    event.preventDefault()
    if (!codeSentTo) return
    setBusy('verify')
    setError(null)
    const result = await premium.verifyCode(codeSentTo, code)
    setBusy(null)
    if (result.error) setError(result.error)
  }

  async function handleGoogle() {
    premium.clearAuthNotice()
    setBusy('google')
    setError(null)
    const result = await premium.signInWithGoogle()
    // On success the page leaves for Google; only an error comes back here.
    if (result.error) {
      setBusy(null)
      setError(result.error)
    }
  }

  if (!premium.providersReady) {
    return <p className="premium-modal__note">Carregando as formas de entrar...</p>
  }

  if (!providers.google && !providers.email) {
    return <p className="premium-modal__note">As contas abrem em breve. Tudo da versão grátis funciona sem conta.</p>
  }

  if (codeSentTo) {
    return (
      <form className="signin" onSubmit={handleVerify}>
        <p className="signin__title">Digite o código</p>
        <p className="premium-modal__note">
          Mandei um código para <strong>{codeSentTo}</strong>. Ele vale por 1 hora.
        </p>
        <label className="field" htmlFor="signin-code">
          <span className="field__label">Código do e-mail</span>
          <div className="form-control-wrapper">
            <input
              id="signin-code"
              className="form-control signin__code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              placeholder="000000"
              required
              minLength={6}
              maxLength={8}
              value={code}
              onChange={(event) => setCode(normalizeCode(event.target.value))}
              autoFocus
            />
          </div>
        </label>
        {error && <p className="field-error">{error}</p>}
        <Button type="submit" variant="primary" icon={<KeyRound size={16} />} loading={busy === 'verify'} loadingLabel="Conferindo..." disabled={code.length < 6}>
          Entrar
        </Button>
        <p className="premium-modal__hint">Não chegou? Olhe em Spam e em Promoções. O e-mail vem de Plano de Corte.</p>
        <div className="signin__row">
          <Button variant="ghost" onClick={() => void sendCode(codeSentTo)} disabled={wait > 0} loading={busy === 'send'} loadingLabel="Enviando...">
            {wait > 0 ? `Mandar de novo em ${wait} s` : 'Mandar outro código'}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setCodeSentTo(null)
              setError(null)
            }}
          >
            Trocar o e-mail
          </Button>
        </div>
      </form>
    )
  }

  return (
    <div className="signin">
      <p className="signin__title">Entre ou crie sua conta</p>
      <p className="premium-modal__hint">É o mesmo caminho para quem já tem conta e para quem está chegando. Sem senha.</p>
      {premium.authNotice && <p className="field-error">{premium.authNotice}</p>}
      {providers.google && (
        <button type="button" className="btn btn--google" onClick={() => void handleGoogle()} disabled={busy !== null}>
          {busy === 'google' ? <span className="spinner" aria-hidden="true" /> : <GoogleMark />}
          <span>{busy === 'google' ? 'Abrindo o Google...' : 'Continuar com o Google'}</span>
        </button>
      )}
      {providers.google && providers.email && (
        <p className="signin__or">
          <span>ou receba um código no e-mail</span>
        </p>
      )}
      {providers.email && (
        <form className="signin__form" onSubmit={handleEmail}>
          <label className="field" htmlFor="signin-email">
            <span className="field__label">Seu e-mail</span>
            <div className="form-control-wrapper">
              <input
                id="signin-email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                className="form-control"
                placeholder="voce@empresa.com.br"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          </label>
          <Button type="submit" variant={providers.google ? 'secondary' : 'primary'} icon={<Mail size={16} />} loading={busy === 'send'} loadingLabel="Enviando...">
            Receber código
          </Button>
        </form>
      )}
      {error && <p className="field-error">{error}</p>}
    </div>
  )
}
