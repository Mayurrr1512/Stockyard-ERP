import { NavLink, Outlet } from 'react-router-dom'
import { AlertTriangle, ArrowLeftRight, Boxes, ClipboardList, LayoutDashboard, RotateCcw, Truck } from 'lucide-react'
import { api, isDemo } from '../api'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/alerts', label: 'Low-stock alerts', icon: AlertTriangle },
  { to: '/purchase-orders', label: 'Purchase orders', icon: ClipboardList },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/movements', label: 'Stock ledger', icon: ArrowLeftRight },
]

export function Layout() {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="favicon.svg" alt="" width={30} height={30} />
          <div>
            <strong>Stockyard</strong>
            <span>Inventory &amp; Purchasing</span>
          </div>
        </div>
        <nav>
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="site">
            <span className="dot" /> Main Yard · Calgary, AB
          </div>
          {isDemo && (
            <button
              className="link-btn"
              onClick={async () => { await api.reset?.(); location.reload() }}
              title="Restore the original demo data"
            >
              <RotateCcw size={14} /> Reset demo data
            </button>
          )}
        </div>
      </aside>
      <main className="main">
        {isDemo && (
          <div className="demo-banner">
            Live demo: data runs in your browser and resets anytime. The full version uses an ASP.NET Core API with SQL.
          </div>
        )}
        <Outlet />
      </main>
    </div>
  )
}
