import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { api } from '../api'
import { useLoad } from '../lib/useLoad'
import { fmtMoney, fmtNum } from '../lib/format'
import { Card, Empty, ErrorBox, PageHeader, SeverityPill, Spinner, StockBar } from '../components/ui'
import { useToast } from '../components/Toast'

export function Alerts() {
  const toast = useToast()
  const navigate = useNavigate()
  const { data, error, reload } = useLoad(() => Promise.all([api.lowStock(), api.products({ lowStock: true })]))
  const [busy, setBusy] = useState(false)

  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return <Spinner />
  const [alerts, products] = data
  const cost = new Map(products.map((p) => [p.id, p.unitCost]))
  const toOrder = alerts.filter((a) => a.suggestedOrderQty > 0)
  const estimate = toOrder.reduce((s, a) => s + a.suggestedOrderQty * (cost.get(a.productId) ?? 0), 0)
  const suppliers = new Set(toOrder.map((a) => a.supplierId)).size

  const generate = async () => {
    setBusy(true)
    try {
      const pos = await api.generateReorders()
      toast(pos.length ? `Created ${pos.length} draft purchase order${pos.length > 1 ? 's' : ''}` : 'Everything low is already on order')
      navigate('/purchase-orders')
    } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'error') } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader
        title="Low-stock alerts"
        subtitle="Items at or below their reorder level, most urgent first."
        actions={toOrder.length > 0 && (
          <button className="btn btn-primary" onClick={generate} disabled={busy}>
            <Sparkles size={16} />Generate {suppliers} draft PO{suppliers > 1 ? 's' : ''} · {fmtMoney(estimate)}
          </button>
        )}
      />
      <Card>
        {alerts.length === 0 ? <Empty>Nothing needs reordering. Nice.</Empty> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Priority</th><th>Item</th><th>Supplier</th><th className="num">On hand</th><th style={{ width: 120 }}>Level</th><th className="num">Reorder at</th><th className="num">On order</th><th className="num">Suggested</th></tr></thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a.productId}>
                    <td><SeverityPill s={a.severity} /></td>
                    <td><div className="strong">{a.name}</div><div className="muted small mono">{a.sku} · {a.category}</div></td>
                    <td className="muted">{a.supplierName}</td>
                    <td className="num strong">{fmtNum(a.quantityOnHand)} <span className="muted small">{a.unit}</span></td>
                    <td><StockBar qty={a.quantityOnHand} level={a.reorderLevel} /></td>
                    <td className="num muted">{fmtNum(a.reorderLevel)}</td>
                    <td className="num">{a.onOrder ? fmtNum(a.onOrder) : <span className="muted">—</span>}</td>
                    <td className="num strong">{a.suggestedOrderQty ? fmtNum(a.suggestedOrderQty) : <span className="muted">Covered</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="muted small">Suggested quantity = the item's reorder quantity minus anything already on an open purchase order. Generating creates one draft PO per supplier for review before it's sent.</p>
    </>
  )
}
