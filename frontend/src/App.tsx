import { HashRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ToastProvider } from './components/Toast'
import { Dashboard } from './pages/Dashboard'
import { Inventory } from './pages/Inventory'
import { Alerts } from './pages/Alerts'
import { PurchaseOrders } from './pages/PurchaseOrders'
import { Suppliers } from './pages/Suppliers'
import { Movements } from './pages/Movements'

export default function App() {
  return (
    <ToastProvider>
      {/* HashRouter so the build works on any static host without rewrite rules. */}
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="alerts" element={<Alerts />} />
            <Route path="purchase-orders" element={<PurchaseOrders />} />
            <Route path="suppliers" element={<Suppliers />} />
            <Route path="movements" element={<Movements />} />
          </Route>
        </Routes>
      </HashRouter>
    </ToastProvider>
  )
}
