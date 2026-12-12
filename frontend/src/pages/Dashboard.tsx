import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, ClipboardList, DollarSign, SlidersHorizontal } from 'lucide-react'
import { api } from '../api'
import { useLoad } from '../lib/useLoad'
import { fmtCompactMoney, fmtMoney, fmtNum, fmtRelative } from '../lib/format'
import { Card, ErrorBox, PageHeader, SeverityPill, Spinner } from '../components/ui'

// Light-mode chart roles (validated categorical slots 1 and 2; one sequential hue for magnitude).
const C = { received: '#257de0', issued: '#f47230', magnitude: '#257de0', grid: '#e5e7eb', axis: '#6b7280' }

export function Dashboard() {
  const { data, error, reload } = useLoad(() => Promise.all([api.dashboard(), api.lowStock()]))
  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return <Spinner />
  const [d, alerts] = data

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Stock, spend and supply at a glance for the main yard." />

      <div className="kpis">
        <Kpi icon={DollarSign} label="Inventory value" value={fmtMoney(d.inventoryValue)} note={`${d.productCount} SKUs across ${d.valueByCategory.length} categories`} />
        <Kpi icon={AlertTriangle} label="Items to reorder" value={String(d.lowStockCount)} tone={d.lowStockCount ? 'warning' : undefined}
          note={d.outOfStockCount ? `${d.outOfStockCount} out of stock` : 'None out of stock'} to="/alerts" />
        <Kpi icon={ClipboardList} label="Open purchase orders" value={String(d.openOrderCount)} note={`${fmtMoney(d.openOrderValue)} committed`} to="/purchase-orders" />
        <Kpi icon={Boxes} label="Active suppliers" value={String(d.supplierCount)} note="Calgary & area" to="/suppliers" />
      </div>

      <div className="grid-2">
        <Card title="Units received vs issued (last 6 months)">
          <div className="chart">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={d.monthlyFlow} barGap={2} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={C.grid} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: C.axis, fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: C.axis, fontSize: 12 }} tickFormatter={(v) => fmtNum(v)} />
                <Tooltip cursor={{ fill: 'rgba(0,0,0,.04)' }} formatter={(v, n) => [fmtNum(Number(v)) + ' units', n]} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: '#374151' }}>{v}</span>} />
                <Bar dataKey="received" name="Received" fill={C.received} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="issued" name="Issued to jobs" fill={C.issued} radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Stock value by category">
          <div className="chart">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={d.valueByCategory} layout="vertical" margin={{ top: 0, right: 48, left: 8, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={130} tickLine={false} axisLine={false} tick={{ fill: '#374151', fontSize: 12 }} />
                <Tooltip cursor={{ fill: 'rgba(0,0,0,.04)' }} formatter={(v) => [fmtMoney(Number(v)), 'Stock value']} />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={16}
                  label={{ position: 'right', fill: '#374151', fontSize: 11, formatter: (v: unknown) => fmtCompactMoney(Number(v)) }}>
                  {d.valueByCategory.map((c) => <Cell key={c.name} fill={C.magnitude} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid-3">
        <Card title="Needs reordering" action={<Link to="/alerts" className="link">View all</Link>}>
          <table className="table compact">
            <thead><tr><th>Item</th><th>Supplier</th><th className="num">On hand</th><th className="num">Reorder at</th><th>Priority</th></tr></thead>
            <tbody>
              {alerts.slice(0, 6).map((a) => (
                <tr key={a.productId}>
                  <td><div className="strong">{a.name}</div><div className="muted small mono">{a.sku}</div></td>
                  <td className="muted">{a.supplierName}</td>
                  <td className="num">{fmtNum(a.quantityOnHand)} <span className="muted small">{a.unit}</span></td>
                  <td className="num muted">{fmtNum(a.reorderLevel)}</td>
                  <td><SeverityPill s={a.severity} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Top materials used (90 days, $)">
          <ol className="rank">
            {d.topIssued.map((t, i) => (
              <li key={t.name}>
                <span className="rank-n">{i + 1}</span>
                <span className="rank-name">{t.name}</span>
                <span className="rank-v">{fmtCompactMoney(t.value)}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card title="Recent stock activity" action={<Link to="/movements" className="link">Open ledger</Link>}>
        <ul className="activity">
          {d.recentActivity.map((m) => (
            <li key={m.id}>
              <span className={`act-icon act-${m.type.toLowerCase()}`}>
                {m.type === 'Receipt' ? <ArrowDownRight size={15} /> : m.type === 'Issue' ? <ArrowUpRight size={15} /> : <SlidersHorizontal size={15} />}
              </span>
              <div className="act-body">
                <div><strong>{m.type === 'Receipt' ? 'Received' : m.type === 'Issue' ? 'Issued' : 'Adjusted'}</strong> {fmtNum(Math.abs(m.quantity))} × {m.productName}</div>
                <div className="muted small">{m.reference || m.note}</div>
              </div>
              <span className="muted small">{fmtRelative(m.createdAt)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}

function Kpi({ icon: Icon, label, value, note, tone, to }: {
  icon: typeof DollarSign; label: string; value: string; note: string; tone?: 'warning'; to?: string
}) {
  const body = (
    <>
      <div className="kpi-top"><span className={`kpi-icon ${tone ? 'kpi-' + tone : ''}`}><Icon size={18} /></span>{label}</div>
      <div className="kpi-value">{value}</div>
      <div className="muted small">{note}</div>
    </>
  )
  return to ? <Link to={to} className="kpi card">{body}</Link> : <div className="kpi card">{body}</div>
}
