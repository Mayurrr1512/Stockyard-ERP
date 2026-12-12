import { useState, type FormEvent } from 'react'
import { CheckCircle2, Plus, Send, Trash2, XCircle } from 'lucide-react'
import { api, type PoStatus, type PurchaseOrder } from '../api'
import { useLoad } from '../lib/useLoad'
import { fmtDate, fmtMoney, fmtMoney2, fmtNum } from '../lib/format'
import { Card, Empty, ErrorBox, PageHeader, PoStatusPill, Spinner } from '../components/ui'
import { Drawer, Modal } from '../components/Modal'
import { useToast } from '../components/Toast'

const tabs: (PoStatus | 'All')[] = ['All', 'Draft', 'Submitted', 'Received', 'Cancelled']

export function PurchaseOrders() {
  const toast = useToast()
  const [tab, setTab] = useState<PoStatus | 'All'>('All')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const { data, error, reload } = useLoad(() => api.purchaseOrders())

  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return <Spinner />
  const rows = tab === 'All' ? data : data.filter((p) => p.status === tab)
  const count = (s: PoStatus | 'All') => (s === 'All' ? data.length : data.filter((p) => p.status === s).length)
  const selected = data.find((p) => p.id === selectedId) ?? null

  const act = async (fn: () => Promise<PurchaseOrder>, msg: string) => {
    try { const po = await fn(); toast(`${po.poNumber} ${msg}`); reload() }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'error') }
  }

  return (
    <>
      <PageHeader
        title="Purchase orders"
        subtitle="Draft, send and receive orders. Receiving adds the stock automatically."
        actions={<button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} />New PO</button>}
      />
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t === 'Submitted' ? 'Awaiting delivery' : t} <span className="count">{count(t)}</span>
          </button>
        ))}
      </div>
      <Card>
        {rows.length === 0 ? <Empty>No purchase orders here.</Empty> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>PO #</th><th>Supplier</th><th>Status</th><th>Ordered</th><th>Expected</th><th className="num">Lines</th><th className="num">Total</th></tr></thead>
              <tbody>
                {rows.map((po) => {
                  const late = po.status === 'Submitted' && po.expectedDate && Date.parse(po.expectedDate) < Date.now() - 864e5
                  return (
                    <tr key={po.id} className="clickable" onClick={() => setSelectedId(po.id)}>
                      <td className="mono strong">{po.poNumber}</td>
                      <td>{po.supplierName}</td>
                      <td><PoStatusPill s={po.status} /></td>
                      <td className="muted">{fmtDate(po.orderDate)}</td>
                      <td className={late ? 'late' : 'muted'}>{po.status === 'Received' ? `Received ${fmtDate(po.receivedDate)}` : fmtDate(po.expectedDate)}{late && ' · late'}</td>
                      <td className="num">{po.lines.length}</td>
                      <td className="num strong">{fmtMoney(po.total)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selected && (
        <Drawer title={selected.poNumber} subtitle={selected.supplierName} onClose={() => setSelectedId(null)}>
          <div className="facts">
            <div><span>Status</span><strong><PoStatusPill s={selected.status} /></strong></div>
            <div><span>Ordered</span><strong>{fmtDate(selected.orderDate)}</strong></div>
            <div><span>{selected.receivedDate ? 'Received' : 'Expected'}</span><strong>{fmtDate(selected.receivedDate ?? selected.expectedDate)}</strong></div>
          </div>
          {selected.notes && <p className="note">{selected.notes}</p>}
          <table className="table compact">
            <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit</th><th className="num">Total</th></tr></thead>
            <tbody>
              {selected.lines.map((l) => (
                <tr key={l.productId}>
                  <td><div className="strong">{l.productName}</div><div className="muted small mono">{l.sku}</div></td>
                  <td className="num">{fmtNum(l.quantity)} <span className="muted small">{l.unit}</span></td>
                  <td className="num">{fmtMoney2(l.unitCost)}</td>
                  <td className="num">{fmtMoney2(l.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={3}>Total</td><td className="num strong">{fmtMoney2(selected.total)}</td></tr></tfoot>
          </table>
          <div className="drawer-actions">
            {selected.status === 'Draft' && <button className="btn btn-primary" onClick={() => act(() => api.submitPo(selected.id), 'sent to supplier')}><Send size={16} />Submit to supplier</button>}
            {selected.status === 'Submitted' && <button className="btn btn-primary" onClick={() => act(() => api.receivePo(selected.id), 'received into stock')}><CheckCircle2 size={16} />Receive all items</button>}
            {(selected.status === 'Draft' || selected.status === 'Submitted') && <button className="btn btn-danger" onClick={() => act(() => api.cancelPo(selected.id), 'cancelled')}><XCircle size={16} />Cancel order</button>}
          </div>
        </Drawer>
      )}
      {creating && <NewPoModal onClose={() => setCreating(false)} onDone={(po) => { setCreating(false); toast(`${po.poNumber} created as draft`); reload(); setSelectedId(po.id) }} />}
    </>
  )
}

function NewPoModal({ onClose, onDone }: { onClose: () => void; onDone: (po: PurchaseOrder) => void }) {
  const meta = useLoad(() => Promise.all([api.suppliers(), api.products()]))
  const [supplierId, setSupplierId] = useState(0)
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<{ productId: number; quantity: number }[]>([])
  const [error, setError] = useState('')

  if (!meta.data) return <Modal title="New purchase order" onClose={onClose}><Spinner /></Modal>
  const [suppliers, products] = meta.data
  const sid = supplierId || suppliers[0]?.id
  const catalog = products.filter((p) => p.supplierId === sid)
  const total = lines.reduce((s, l) => s + l.quantity * (products.find((p) => p.id === l.productId)?.unitCost ?? 0), 0)

  const addLine = () => {
    const next = catalog.find((p) => !lines.some((l) => l.productId === p.id))
    if (next) setLines([...lines, { productId: next.id, quantity: next.reorderQuantity }])
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('')
    try { onDone(await api.createPurchaseOrder({ supplierId: sid, notes, lines })) }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed') }
  }

  return (
    <Modal title="New purchase order" onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <label>Supplier
          <select value={sid} onChange={(e) => { setSupplierId(Number(e.target.value)); setLines([]) }}>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.leadTimeDays}-day lead time</option>)}
          </select>
        </label>
        <div className="lines">
          {lines.map((l, i) => {
            const p = products.find((x) => x.id === l.productId)
            return (
              <div className="line" key={i}>
                <select value={l.productId} onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, productId: Number(e.target.value) } : x))} aria-label="Product">
                  {catalog.map((c) => <option key={c.id} value={c.id}>{c.sku} · {c.name}</option>)}
                </select>
                <input type="number" min={1} value={l.quantity} aria-label="Quantity" onChange={(e) => setLines(lines.map((x, j) => j === i ? { ...x, quantity: Number(e.target.value) } : x))} />
                <span className="muted small line-total">{p && fmtMoney2(p.unitCost * l.quantity)}</span>
                <button type="button" className="icon-btn" onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label="Remove line"><Trash2 size={15} /></button>
              </div>
            )
          })}
          <button type="button" className="btn btn-sm" onClick={addLine} disabled={lines.length >= catalog.length}><Plus size={14} />Add line</button>
        </div>
        <label>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery instructions" /></label>
        {error && <div className="form-error">{error}</div>}
        <footer className="form-foot">
          <span className="muted">Total <strong>{fmtMoney2(total)}</strong></span>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={lines.length === 0}>Create draft</button>
        </footer>
      </form>
    </Modal>
  )
}
