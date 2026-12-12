import type { ReactNode } from 'react'
import { AlertOctagon, AlertTriangle, CheckCircle2, Circle, Clock, FileText, Truck, XCircle } from 'lucide-react'
import type { PoStatus, Product, Severity } from '../api'

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  )
}

export function Card({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          {title && <h3>{title}</h3>}
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

/** Status is always shown as icon + text, never colour alone. */
export function StockStatus({ p }: { p: Pick<Product, 'quantityOnHand' | 'reorderLevel'> }) {
  if (p.quantityOnHand === 0) return <span className="pill pill-critical"><AlertOctagon size={13} />Out of stock</span>
  if (p.quantityOnHand <= p.reorderLevel) return <span className="pill pill-warning"><AlertTriangle size={13} />Reorder</span>
  return <span className="pill pill-good"><CheckCircle2 size={13} />In stock</span>
}

export function SeverityPill({ s }: { s: Severity }) {
  if (s === 'critical') return <span className="pill pill-critical"><AlertOctagon size={13} />Out of stock</span>
  if (s === 'high') return <span className="pill pill-serious"><AlertTriangle size={13} />Urgent</span>
  return <span className="pill pill-warning"><AlertTriangle size={13} />Reorder soon</span>
}

const poIcon = { Draft: FileText, Submitted: Truck, Received: CheckCircle2, Cancelled: XCircle }
export function PoStatusPill({ s }: { s: PoStatus }) {
  const Icon = poIcon[s] ?? Circle
  return <span className={`pill pill-po-${s.toLowerCase()}`}><Icon size={13} />{s === 'Submitted' ? 'Awaiting delivery' : s}</span>
}

export function StockBar({ qty, level }: { qty: number; level: number }) {
  // Bar scaled so the reorder level sits at 50%; the tick marks it.
  const pct = Math.min(100, (qty / Math.max(1, level * 2)) * 100)
  const tone = qty === 0 ? 'critical' : qty <= level ? 'warning' : 'good'
  return (
    <div className="stockbar" title={`${qty} on hand · reorder at ${level}`}>
      <div className={`stockbar-fill tone-${tone}`} style={{ width: `${pct}%` }} />
      <div className="stockbar-tick" />
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><Clock size={18} />{children}</div>
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-box">
      <AlertOctagon size={18} />
      <div>
        <strong>Couldn't load data.</strong> {message}
        <div className="muted small">Is the API running on http://localhost:5080? Or start the frontend in demo mode with <code>npm run dev:demo</code>.</div>
      </div>
      {onRetry && <button className="btn" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export function Spinner() { return <div className="spinner" aria-label="Loading" /> }
