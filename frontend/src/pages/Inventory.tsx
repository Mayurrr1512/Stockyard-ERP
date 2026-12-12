import { useEffect, useState, type FormEvent } from 'react'
import { Download, FileSpreadsheet, Pencil, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { api, ApiError, isDemo, type MovementType, type Product, type ProductInput, type Supplier } from '../api'
import { useLoad } from '../lib/useLoad'
import { fmtDate, fmtMoney, fmtMoney2, fmtNum } from '../lib/format'
import { Card, Empty, ErrorBox, PageHeader, Spinner, StockBar, StockStatus } from '../components/ui'
import { Drawer, Modal } from '../components/Modal'
import { useToast } from '../components/Toast'

export function Inventory() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [category, setCategory] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [adjusting, setAdjusting] = useState<Product | null>(null)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [viewing, setViewing] = useState<Product | null>(null)

  useEffect(() => { const t = setTimeout(() => setDebounced(search), 250); return () => clearTimeout(t) }, [search])

  const products = useLoad(() => api.products({ search: debounced, category, lowStock: lowOnly }), [debounced, category, lowOnly])
  const meta = useLoad(() => Promise.all([api.categories(), api.suppliers()]))
  const [categories, suppliers] = meta.data ?? [[], []]
  const rows = products.data ?? []
  const total = rows.reduce((s, p) => s + p.stockValue, 0)

  const exportAs = async (f: 'csv' | 'xlsx') => {
    try { await api.exportInventory(f) } catch (e) { toast(e instanceof Error ? e.message : 'Export failed', 'error'); return }
    toast(isDemo && f === 'xlsx' ? 'Demo mode exports CSV (opens in Excel). The API version builds a styled .xlsx.' : `Inventory exported as ${f.toUpperCase()}`)
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Every SKU in the yard and warehouse, with live on-hand quantities."
        actions={<>
          <button className="btn" onClick={() => exportAs('csv')}><Download size={16} />CSV</button>
          <button className="btn" onClick={() => exportAs('xlsx')}><FileSpreadsheet size={16} />Excel</button>
          <button className="btn btn-primary" onClick={() => setEditing('new')}><Plus size={16} />Add product</button>
        </>}
      />

      <Card>
        <div className="filters">
          <label className="search">
            <Search size={16} />
            <input placeholder="Search name, SKU or location" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
          </label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <label className="check">
            <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Needs reorder only
          </label>
          <span className="muted small filters-sum">{rows.length} items · {fmtMoney(total)}</span>
        </div>

        {products.error ? <ErrorBox message={products.error} onRetry={products.reload} /> : !products.data ? <Spinner /> : rows.length === 0 ? (
          <Empty>No products match these filters.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>SKU</th><th>Product</th><th>Category</th><th>Location</th>
                  <th className="num">On hand</th><th style={{ width: 120 }}>Level</th><th className="num">Unit cost</th>
                  <th className="num">Value</th><th>Status</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="clickable" onClick={() => setViewing(p)}>
                    <td className="mono small">{p.sku}</td>
                    <td className="cell-product"><div className="strong">{p.name}</div><div className="muted small">{p.supplierName}</div></td>
                    <td className="muted nowrap">{p.category}</td>
                    <td className="muted nowrap">{p.location}</td>
                    <td className="num strong">{fmtNum(p.quantityOnHand)} <span className="muted small">{p.unit}</span></td>
                    <td><StockBar qty={p.quantityOnHand} level={p.reorderLevel} /></td>
                    <td className="num">{fmtMoney2(p.unitCost)}</td>
                    <td className="num">{fmtMoney(p.stockValue)}</td>
                    <td><StockStatus p={p} /></td>
                    <td className="row-actions" onClick={(e) => e.stopPropagation()}>
                      <button className="btn btn-sm" onClick={() => setAdjusting(p)} title="Adjust stock"><SlidersHorizontal size={14} />Adjust</button>
                      <button className="icon-btn" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}><Pencil size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {adjusting && (
        <AdjustModal product={adjusting} onClose={() => setAdjusting(null)}
          onDone={(msg) => { setAdjusting(null); toast(msg); products.reload() }} />
      )}
      {editing && (
        <ProductModal product={editing === 'new' ? null : editing} categories={categories} suppliers={suppliers}
          onClose={() => setEditing(null)}
          onDone={(msg) => { setEditing(null); toast(msg); products.reload(); meta.reload() }} />
      )}
      {viewing && <ProductDrawer product={viewing} onClose={() => setViewing(null)} onAdjust={() => { setAdjusting(viewing); setViewing(null) }} />}
    </>
  )
}

function AdjustModal({ product, onClose, onDone }: { product: Product; onClose: () => void; onDone: (msg: string) => void }) {
  const [type, setType] = useState<MovementType>('Issue')
  const [qty, setQty] = useState('')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const n = Number(qty)
  const after = type === 'Receipt' ? product.quantityOnHand + n : type === 'Issue' ? product.quantityOnHand - n : n

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await api.adjustStock(product.id, { type, quantity: n, reference, note })
      onDone(`${product.name}: ${fmtNum(product.quantityOnHand)} → ${fmtNum(after)} ${product.unit}`)
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong')
    } finally { setBusy(false) }
  }

  return (
    <Modal title={`Adjust stock · ${product.sku}`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <p className="muted">{product.name} · <strong>{fmtNum(product.quantityOnHand)} {product.unit}</strong> on hand</p>
        <div className="segmented" role="radiogroup" aria-label="Movement type">
          {([['Issue', 'Issue to job'], ['Receipt', 'Receive'], ['Adjustment', 'Cycle count']] as const).map(([v, label]) => (
            <button type="button" key={v} role="radio" aria-checked={type === v} className={type === v ? 'on' : ''} onClick={() => setType(v)}>{label}</button>
          ))}
        </div>
        <label>{type === 'Adjustment' ? 'Counted quantity' : 'Quantity'} ({product.unit})
          <input type="number" min={type === 'Adjustment' ? 0 : 1} required autoFocus value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label>{type === 'Issue' ? 'Job / site' : 'Reference'}
          <input placeholder={type === 'Issue' ? 'JOB-2041 Bridgeland Townhomes' : type === 'Receipt' ? 'Packing slip #' : 'Cycle count'} value={reference} onChange={(e) => setReference(e.target.value)} />
        </label>
        <label>Note <input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {qty !== '' && (
          <div className={`preview ${after < 0 ? 'bad' : after <= product.reorderLevel ? 'warn' : ''}`}>
            After this change: <strong>{fmtNum(after)} {product.unit}</strong>
            {after >= 0 && after <= product.reorderLevel && ' (at or below reorder level)'}
            {after < 0 && ' (not enough stock)'}
          </div>
        )}
        {error && <div className="form-error">{error}</div>}
        <footer className="form-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || qty === ''}>Save movement</button>
        </footer>
      </form>
    </Modal>
  )
}

function ProductModal({ product, categories, suppliers, onClose, onDone }: {
  product: Product | null; categories: string[]; suppliers: Supplier[]; onClose: () => void; onDone: (msg: string) => void
}) {
  const [f, setF] = useState<ProductInput>(product ?? {
    sku: '', name: '', category: categories[0] ?? '', unit: 'ea', unitCost: 0, quantityOnHand: 0,
    reorderLevel: 10, reorderQuantity: 20, location: '', supplierId: suppliers[0]?.id ?? 0,
  })
  const [error, setError] = useState('')
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setF((x) => ({ ...x, [k]: v }))

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('')
    try {
      if (product) { await api.updateProduct(product.id, f); onDone(`Saved ${f.name}`) }
      else { await api.createProduct(f); onDone(`Added ${f.name}`) }
    } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong') }
  }

  return (
    <Modal title={product ? `Edit ${product.sku}` : 'Add product'} onClose={onClose} wide>
      <form onSubmit={submit} className="form form-grid">
        <label>SKU<input required value={f.sku} onChange={(e) => set('sku', e.target.value)} placeholder="LUM-2X4-8" /></label>
        <label className="span-2">Name<input required value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
        <label>Category
          <input list="cats" required value={f.category} onChange={(e) => set('category', e.target.value)} />
          <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label>Unit<input required value={f.unit} onChange={(e) => set('unit', e.target.value)} placeholder="ea, sheet, bag" /></label>
        <label>Unit cost ($)<input type="number" step="0.01" min={0} required value={f.unitCost} onChange={(e) => set('unitCost', Number(e.target.value))} /></label>
        <label>{product ? 'On hand (use Adjust)' : 'Opening quantity'}
          <input type="number" min={0} disabled={!!product} value={f.quantityOnHand} onChange={(e) => set('quantityOnHand', Number(e.target.value))} />
        </label>
        <label>Reorder level<input type="number" min={0} required value={f.reorderLevel} onChange={(e) => set('reorderLevel', Number(e.target.value))} /></label>
        <label>Reorder quantity<input type="number" min={1} required value={f.reorderQuantity} onChange={(e) => set('reorderQuantity', Number(e.target.value))} /></label>
        <label>Location<input value={f.location} onChange={(e) => set('location', e.target.value)} placeholder="Yard A1" /></label>
        <label className="span-2">Supplier
          <select value={f.supplierId} onChange={(e) => set('supplierId', Number(e.target.value))}>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {error && <div className="form-error span-3">{error}</div>}
        <footer className="form-foot span-3">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">{product ? 'Save changes' : 'Add product'}</button>
        </footer>
      </form>
    </Modal>
  )
}

function ProductDrawer({ product: p, onClose, onAdjust }: { product: Product; onClose: () => void; onAdjust: () => void }) {
  const moves = useLoad(() => api.productMovements(p.id), [p.id])
  return (
    <Drawer title={p.name} subtitle={p.sku} onClose={onClose}>
      <div className="facts">
        <div><span>On hand</span><strong>{fmtNum(p.quantityOnHand)} {p.unit}</strong></div>
        <div><span>Reorder at</span><strong>{fmtNum(p.reorderLevel)}</strong></div>
        <div><span>Reorder qty</span><strong>{fmtNum(p.reorderQuantity)}</strong></div>
        <div><span>Unit cost</span><strong>{fmtMoney2(p.unitCost)}</strong></div>
        <div><span>Stock value</span><strong>{fmtMoney(p.stockValue)}</strong></div>
        <div><span>Location</span><strong>{p.location || '—'}</strong></div>
      </div>
      <p className="muted small">Supplier: {p.supplierName} · <StockStatus p={p} /></p>
      <button className="btn btn-primary" onClick={onAdjust}><SlidersHorizontal size={16} />Adjust stock</button>
      <h4 className="section-title">Movement history</h4>
      {!moves.data ? <Spinner /> : moves.data.length === 0 ? <Empty>No movements yet.</Empty> : (
        <table className="table compact">
          <thead><tr><th>Date</th><th>Type</th><th>Reference</th><th className="num">Qty</th></tr></thead>
          <tbody>
            {moves.data.map((m) => (
              <tr key={m.id}>
                <td className="muted small">{fmtDate(m.createdAt)}</td>
                <td>{m.type}</td>
                <td className="small">{m.reference}</td>
                <td className={`num strong ${m.quantity < 0 ? 'neg' : 'pos'}`}>{m.quantity > 0 ? '+' : ''}{fmtNum(m.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Drawer>
  )
}
