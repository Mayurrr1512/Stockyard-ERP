const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })
const money2 = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
const num = new Intl.NumberFormat('en-CA')

export const fmtMoney = (v: number) => money.format(v)
export const fmtMoney2 = (v: number) => money2.format(v)
export const fmtNum = (v: number) => num.format(v)
export const fmtCompactMoney = (v: number) =>
  v >= 1000 ? `$${(v / 1000).toFixed(v >= 100000 ? 0 : 1)}k` : `$${Math.round(v)}`
export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'
export const fmtRelative = (iso: string) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 864e5)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 30) return `${days} days ago`
  return fmtDate(iso)
}
