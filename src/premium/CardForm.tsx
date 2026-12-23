import { useEffect, useRef, useState } from 'react'
import { MP_PUBLIC_KEY } from './config'

/**
 * Mercado Pago's own card form (Card Payment Brick). The card fields are Mercado Pago's secure
 * frames: the numbers go straight to Mercado Pago, and our page only gets a one-use token.
 * Shown only when the site has the public key (VITE_MP_PUBLIC_KEY); without it, the monthly plan
 * goes to Mercado Pago's page as before. To undo this, remove the key or this component.
 */
const SDK_URL = 'https://sdk.mercadopago.com/js/v2'

interface BrickController {
  unmount: () => void
}
interface MercadoPagoSdk {
  bricks: () => { create: (name: 'cardPayment', container: string, settings: unknown) => Promise<BrickController> }
}
type MercadoPagoCtor = new (publicKey: string, options: { locale: string }) => MercadoPagoSdk

let sdkPromise: Promise<MercadoPagoCtor> | null = null
function loadSdk(): Promise<MercadoPagoCtor> {
  const existing = (window as unknown as { MercadoPago?: MercadoPagoCtor }).MercadoPago
  if (existing) return Promise.resolve(existing)
  sdkPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SDK_URL
    script.async = true
    script.onload = () => {
      const ctor = (window as unknown as { MercadoPago?: MercadoPagoCtor }).MercadoPago
      if (ctor) resolve(ctor)
      else reject(new Error('sdk'))
    }
    script.onerror = () => {
      sdkPromise = null
      reject(new Error('sdk'))
    }
    document.head.appendChild(script)
  })
  return sdkPromise
}

/** What the Brick hands to onSubmit. Only the token leaves our page. */
interface BrickFormData {
  token?: string
}

interface CardFormProps {
  amount: number
  /** Sends the token to our server; resolves with an error message, or null when it went through. */
  onToken: (token: string) => Promise<string | null>
}

export function CardForm({ amount, onToken }: CardFormProps) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [error, setError] = useState<string | null>(null)
  const onTokenRef = useRef(onToken)
  onTokenRef.current = onToken
  const containerId = 'mp-card-form'

  useEffect(() => {
    if (!MP_PUBLIC_KEY) return
    let controller: BrickController | null = null
    let cancelled = false
    loadSdk()
      .then(async (MercadoPago) => {
        if (cancelled) return
        const mp = new MercadoPago(MP_PUBLIC_KEY as string, { locale: 'pt-BR' })
        controller = await mp.bricks().create('cardPayment', containerId, {
          initialization: { amount },
          customization: { paymentMethods: { maxInstallments: 1 }, visual: { hidePaymentButton: false } },
          callbacks: {
            onReady: () => setState('ready'),
            onError: () => setError('Não consegui carregar o formulário do cartão. Tente de novo.'),
            onSubmit: async (formData: BrickFormData) => {
              setError(null)
              if (!formData.token) throw new Error('token')
              const problem = await onTokenRef.current(formData.token)
              if (problem) {
                setError(problem)
                throw new Error(problem)
              }
            },
          },
        })
        if (cancelled) controller.unmount()
      })
      .catch(() => setState('failed'))
    return () => {
      cancelled = true
      controller?.unmount()
    }
  }, [amount])

  if (!MP_PUBLIC_KEY) return null
  return (
    <div className="card-form">
      {state === 'loading' && <p className="premium-modal__note">Carregando o formulário seguro do Mercado Pago...</p>}
      {state === 'failed' && <p className="field-error">Não consegui abrir o formulário do cartão. Confira a internet e tente de novo.</p>}
      <div id={containerId} />
      {error && <p className="field-error">{error}</p>}
      <p className="premium-modal__hint">Os dados do cartão vão direto para o Mercado Pago. O Plano de Corte não vê nem guarda o número do cartão.</p>
    </div>
  )
}
