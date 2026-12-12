import { useState, type FormEvent } from 'react'
import { Clock, Mail, MapPin, Pencil, Phone, Plus } from 'lucide-react'
import { api, type Supplier, type SupplierInput } from '../api'
import { useLoad } from '../lib/useLoad'
import { ErrorBox, PageHeader, Spinner } from '../components/ui'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'

export function Suppliers() {
  const toast = useToast()
  const { data, error, reload } = useLoad(() => api.suppliers())
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return <Spinner />

  return (
    <>
      <PageHeader title="Suppliers" subtitle="Vendors, contacts and typical lead times."
        actions={<button className="btn btn-primary" onClick={() => setEditing('new')}><Plus size={16} />Add supplier</button>} />
      <div className="supplier-grid">
        {data.map((s) => (
          <article key={s.id} className="card supplier">
            <header>
              <div className="avatar">{s.name.split(' ').slice(0, 2).map((w) => w[0]).join('')}</div>
              <div>
                <h3>{s.name}</h3>
                <div className="muted small">{s.contactName}</div>
              </div>
              <button className="icon-btn" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}><Pencil size={15} /></button>
            </header>
            <ul className="contact">
              <li><Mail size={14} />{s.email}</li>
              <li><Phone size={14} />{s.phone}</li>
              <li><MapPin size={14} />{s.city}</li>
              <li><Clock size={14} />{s.leadTimeDays}-day lead time</li>
            </ul>
            <footer>
              <span><strong>{s.productCount}</strong> products</span>
              <span><strong>{s.openOrders}</strong> open orders</span>
            </footer>
          </article>
        ))}
      </div>
      {editing && <SupplierModal supplier={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
        onDone={(m) => { setEditing(null); toast(m); reload() }} />}
    </>
  )
}

function SupplierModal({ supplier, onClose, onDone }: { supplier: Supplier | null; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState<SupplierInput>(supplier ?? { name: '', contactName: '', email: '', phone: '', city: 'Calgary, AB', leadTimeDays: 5 })
  const [error, setError] = useState('')
  const set = <K extends keyof SupplierInput>(k: K, v: SupplierInput[K]) => setF((x) => ({ ...x, [k]: v }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      if (supplier) await api.updateSupplier(supplier.id, f); else await api.createSupplier(f)
      onDone(`Saved ${f.name}`)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed') }
  }
  return (
    <Modal title={supplier ? 'Edit supplier' : 'Add supplier'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>Company name<input required value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
        <label>Contact<input value={f.contactName} onChange={(e) => set('contactName', e.target.value)} /></label>
        <label>Email<input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></label>
        <label>Phone<input value={f.phone} onChange={(e) => set('phone', e.target.value)} /></label>
        <label>City<input value={f.city} onChange={(e) => set('city', e.target.value)} /></label>
        <label>Lead time (days)<input type="number" min={0} value={f.leadTimeDays} onChange={(e) => set('leadTimeDays', Number(e.target.value))} /></label>
        {error && <div className="form-error">{error}</div>}
        <footer className="form-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">Save</button>
        </footer>
      </form>
    </Modal>
  )
}
