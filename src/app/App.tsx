import { useCallback, useEffect, useState } from 'react'
import { usePersistentState } from '../shared/hooks/usePersistentState'
import { useCuttingOrder } from '../features/cutting-order/useCuttingOrder'
import { useSheetCuttingOrder } from '../features/sheet-cutting/useSheetCuttingOrder'
import { isLocalSavedOrderList, upsertLocalOrder, type LocalSavedOrder } from '../orders/localOrders'
import { LeftoversProvider } from '../leftovers/LeftoversProvider'
import { MaterialsProvider } from '../materials/MaterialsProvider'
import { AccountPage } from '../pages/AccountPage'
import { LegalPage } from '../pages/LegalPage'
import { CutsPage, type PlanType } from '../pages/CutsPage'
import { HomePage } from '../pages/HomePage'
import { MaterialsPage } from '../pages/MaterialsPage'
import { OrdersPage } from '../pages/OrdersPage'
import { PremiumModal } from '../premium/PremiumModal'
import { PremiumProvider } from '../premium/PremiumContext'
import { usePremium } from '../premium/premiumState'
import { SettingsProvider } from '../settings/SettingsProvider'
import { createId } from '../shared/utils/id'
import { AppShell } from './AppShell'
import { useRoute } from './navigation'
import '../styles/tokens.css'
import '../styles/global.css'
import '../styles/components.css'
import '../styles/site.css'
import '../styles/animations.css'
import '../styles/print.css'

function App() {
  const [isPremiumOpen, setIsPremiumOpen] = useState(false)
  const [signInFirst, setSignInFirst] = useState(false)
  const openPremium = useCallback(() => {
    setSignInFirst(false)
    setIsPremiumOpen(true)
  }, [])
  const openSignIn = useCallback(() => {
    setSignInFirst(true)
    setIsPremiumOpen(true)
  }, [])

  return (
    <SettingsProvider>
      <PremiumProvider onOpenPremium={openPremium} onOpenSignIn={openSignIn}>
        <MaterialsProvider>
          <LeftoversProvider>
            <AppContent />
          </LeftoversProvider>
        </MaterialsProvider>
        <PremiumModal open={isPremiumOpen} signInFirst={signInFirst} onClose={() => setIsPremiumOpen(false)} />
      </PremiumProvider>
    </SettingsProvider>
  )
}

function AppContent() {
  const premium = usePremium()
  const [route, navigate] = useRoute()
  const linear = useCuttingOrder()
  const sheet = useSheetCuttingOrder()

  const [orderName, setOrderName] = usePersistentState<string>(
    'order-name',
    () => '',
    (value): value is string => typeof value === 'string',
  )
  const [planType, setPlanType] = usePersistentState<PlanType>(
    'active-tab',
    () => 'linear',
    (value): value is PlanType => value === 'linear' || value === 'sheet',
  )
  const [savedOrders, setSavedOrders] = usePersistentState<LocalSavedOrder[]>('saved-orders', () => [], isLocalSavedOrderList)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)

  // Back from Mercado Pago's payment page: show the Premium window with the fresh status.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('premium') !== 'voltou') return
    params.delete('premium')
    const query = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash)
    void premium.refreshSubscription()
    premium.openPremium()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startNewOrder() {
    linear.resetOrder()
    sheet.resetOrder()
    setOrderName('')
    setSavedMessage(null)
  }

  function saveCurrentOrder() {
    const name = orderName.trim() || `Ordem de ${new Date().toLocaleDateString('pt-BR')}`
    setSavedOrders((prev) => upsertLocalOrder(prev, { name, linear: linear.order, sheet: sheet.order }, createId(), new Date()))
    if (!orderName.trim()) setOrderName(name)
    setSavedMessage(`"${name}" foi salva em Ordens, neste aparelho.`)
  }

  function openLocalOrder(saved: LocalSavedOrder) {
    linear.replaceOrder(saved.linear)
    sheet.replaceOrder(saved.sheet)
    setOrderName(saved.name)
    setSavedMessage(null)
    navigate('cortes')
  }

  function startCutting(type: PlanType) {
    setPlanType(type)
    navigate('cortes')
  }

  return (
    <AppShell route={route} onNavigate={navigate}>
      {route === 'inicio' && (
        <HomePage
          orderName={orderName}
          linearOrder={linear.order}
          sheetOrder={sheet.order}
          savedOrders={savedOrders}
          onStart={startCutting}
          onContinue={() => navigate('cortes')}
          onOpenOrder={openLocalOrder}
          onNavigate={navigate}
        />
      )}
      {route === 'cortes' && (
        <CutsPage
          planType={planType}
          onPlanTypeChange={setPlanType}
          orderName={orderName}
          onOrderNameChange={(value) => {
            setOrderName(value)
            setSavedMessage(null)
          }}
          linear={linear}
          sheet={sheet}
          onStartNewOrder={startNewOrder}
          onSaveOrder={saveCurrentOrder}
          savedMessage={savedMessage}
        />
      )}
      {route === 'ordens' && (
        <OrdersPage
          savedOrders={savedOrders}
          onSaveCurrent={saveCurrentOrder}
          currentName={orderName}
          onOpenOrder={openLocalOrder}
          onDeleteOrder={(id) => setSavedOrders((prev) => prev.filter((item) => item.id !== id))}
          linearOrder={linear.order}
          sheetOrder={sheet.order}
          onOpenCloudLinear={(name, order) => {
            linear.replaceOrder(order)
            setOrderName(name)
            setPlanType('linear')
            navigate('cortes')
          }}
          onOpenCloudSheet={(name, order) => {
            sheet.replaceOrder(order)
            setOrderName(name)
            setPlanType('sheet')
            navigate('cortes')
          }}
        />
      )}
      {route === 'materiais' && <MaterialsPage />}
      {route === 'conta' && <AccountPage savedOrderCount={savedOrders.length} />}
      {(route === 'termos' || route === 'privacidade') && <LegalPage kind={route} />}
    </AppShell>
  )
}

export default App
