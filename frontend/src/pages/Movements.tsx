import { useState } from 'react'
import { api, type MovementType } from '../api'
import { useLoad } from '../lib/useLoad'
import { fmtDate, fmtNum } from '../lib/format'
import { Card, ErrorBox, PageHeader, Spinner } from '../components/ui'

export function Movements() {
  const [type, setType] = useState<MovementType | ''>('')
  const { data, error, reload } = useLoad(() => api.movements(type || undefined), [type])
  return (
    <>
      <PageHeader title="Stock ledger" subtitle="Every receipt, issue and count, newest first. Stock never changes without a record here." />
      <div className="tabs">
        {(['', 'Receipt', 'Issue', 'Adjustment'] as const).map((t) => (
          <button key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>{t === '' ? 'All' : t === 'Issue' ? 'Issues to jobs' : t + 's'}</button>
        ))}
      </div>
      <Card>
        {error ? <ErrorBox message={error} onRetry={reload} /> : !data ? <Spinner /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Date</th><th>Type</th><th>SKU</th><th>Product</th><th>Reference</th><th>Note</th><th className="num">Qty</th></tr></thead>
              <tbody>
                {data.map((m) => (
                  <tr key={m.id}>
                    <td className="muted">{fmtDate(m.createdAt)}</td>
                    <td><span className={`tag tag-${m.type.toLowerCase()}`}>{m.type}</span></td>
                    <td className="mono small">{m.sku}</td>
                    <td>{m.productName}</td>
                    <td className="small">{m.reference}</td>
                    <td className="muted small">{m.note}</td>
                    <td className={`num strong ${m.quantity < 0 ? 'neg' : 'pos'}`}>{m.quantity > 0 ? '+' : ''}{fmtNum(m.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
