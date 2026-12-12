/**
 * In-browser implementation of the API for the live demo (VITE_DEMO=true).
 * It loads the same seed-data.json the .NET API uses, mirrors the business rules
 * in InventoryService.cs, and keeps changes in localStorage.
 */
import seed from '../../../backend/Stockyard.Api/Data/seed-data.json'
import { ApiError } from './http'
import type {
  Api, DashboardSummary, LowStockAlert, Movement, MovementType, PoStatus, Product,
  ProductInput, PurchaseOrder, PurchaseOrderInput, Supplier, SupplierInput,
} from './types'

interface RawProduct extends ProductInput { id: number }
interface RawSupplier extends SupplierInput { id: number }
interface RawMovement { id: number; productId: number; type: MovementType; quantity: number; reference: string; note: string; createdAt: string }
interface RawPo {
  id: number; poNumber: string; supplierId: number; status: PoStatus; orderDate: string
  expectedDate: string | null; receivedDate: string | null; notes: string
  lines: { productId: number; quantity: number; unitCost: number }[]
}
interface Db { suppliers: RawSupplier[]; products: RawProduct[]; movements: RawMovement[]; purchaseOrders: RawPo[] }

const KEY = 'stockyard-demo-v1'
const OPEN: PoStatus[] = ['Draft', 'Submitted']

function daysAgo(n: number) {
  const d = new Date()
  d.setUTCHours(9, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString()
}

function fresh(): Db {
  return {
    suppliers: seed.suppliers.map((s) => ({ ...s })),
    products: seed.products.map((p) => ({ ...p })),
    movements: seed.movements.map((m) => ({
      id: m.id, productId: m.productId, type: m.type as MovementType, quantity: m.quantity,
      reference: m.reference, note: m.note, createdAt: daysAgo(m.daysAgo),
    })),
    purchaseOrders: seed.purchaseOrders.map((p) => ({
      id: p.id, poNumber: p.poNumber, supplierId: p.supplierId, status: p.status as PoStatus, notes: p.notes,
      orderDate: daysAgo(p.orderDaysAgo),
      expectedDate: p.expectedDaysAgo == null ? null : daysAgo(p.expectedDaysAgo),
      receivedDate: p.receivedDaysAgo == null ? null : daysAgo(p.receivedDaysAgo),
      lines: p.lines.map((l) => ({ ...l })),
    })),
  }
}

let db: Db = (() => {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved) return JSON.parse(saved) as Db
  } catch { /* storage unavailable */ }
  return fresh()
})()

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* ignore */ } }
const delay = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 120))
const nextId = (rows: { id: number }[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1
const supplierName = (id: number) => db.suppliers.find((s) => s.id === id)?.name ?? ''
const byNewest = (a: { createdAt: string; id: number }, b: { createdAt: string; id: number }) =>
  b.createdAt.localeCompare(a.createdAt) || b.id - a.id

function toProduct(p: RawProduct): Product {
  return { ...p, supplierName: supplierName(p.supplierId), stockValue: p.quantityOnHand * p.unitCost, isLowStock: p.quantityOnHand <= p.reorderLevel }
}
function toMovement(m: RawMovement): Movement {
  const p = db.products.find((x) => x.id === m.productId)
  return { ...m, sku: p?.sku ?? '', productName: p?.name ?? '' }
}
function toPo(po: RawPo): PurchaseOrder {
  const lines = po.lines.map((l) => {
    const p = db.products.find((x) => x.id === l.productId)
    return { ...l, sku: p?.sku ?? '', productName: p?.name ?? '', unit: p?.unit ?? '', lineTotal: l.quantity * l.unitCost }
  })
  return { ...po, supplierName: supplierName(po.supplierId), lines, total: lines.reduce((s, l) => s + l.lineTotal, 0) }
}
function getPo(id: number) {
  const po = db.purchaseOrders.find((p) => p.id === id)
  if (!po) throw new ApiError('Purchase order not found')
  return po
}
function onOrder(productId: number) {
  return db.purchaseOrders.filter((p) => OPEN.includes(p.status))
    .flatMap((p) => p.lines).filter((l) => l.productId === productId).reduce((s, l) => s + l.quantity, 0)
}
function lowStock(): LowStockAlert[] {
  const rank = { critical: 0, high: 1, low: 2 }
  return db.products.filter((p) => p.quantityOnHand <= p.reorderLevel).map((p) => {
    const ordered = onOrder(p.id)
    const severity = p.quantityOnHand === 0 ? 'critical' : p.quantityOnHand <= Math.floor(p.reorderLevel / 2) ? 'high' : 'low'
    return {
      productId: p.id, sku: p.sku, name: p.name, category: p.category, unit: p.unit,
      quantityOnHand: p.quantityOnHand, reorderLevel: p.reorderLevel,
      suggestedOrderQty: Math.max(0, p.reorderQuantity - ordered),
      supplierId: p.supplierId, supplierName: supplierName(p.supplierId), onOrder: ordered, severity,
    } as LowStockAlert
  }).sort((a, b) => rank[a.severity] - rank[b.severity] ||
    a.quantityOnHand / Math.max(1, a.reorderLevel) - b.quantityOnHand / Math.max(1, b.reorderLevel))
}
function createPo(input: PurchaseOrderInput): RawPo {
  const supplier = db.suppliers.find((s) => s.id === input.supplierId)
  if (!supplier) throw new ApiError('Supplier not found')
  if (!input.lines.length) throw new ApiError('A purchase order needs at least one line.')
  const year = new Date().getUTCFullYear()
  const prefix = `PO-${year}-`
  const max = db.purchaseOrders.filter((p) => p.poNumber.startsWith(prefix))
    .reduce((m, p) => Math.max(m, Number(p.poNumber.slice(prefix.length)) || 0), 0)
  const expected = new Date(); expected.setUTCDate(expected.getUTCDate() + supplier.leadTimeDays)
  const po: RawPo = {
    id: nextId(db.purchaseOrders), poNumber: `${prefix}${String(max + 1).padStart(4, '0')}`,
    supplierId: supplier.id, status: 'Draft', orderDate: new Date().toISOString(),
    expectedDate: input.expectedDate ?? expected.toISOString(), receivedDate: null, notes: input.notes ?? '',
    lines: input.lines.map((l) => {
      const p = db.products.find((x) => x.id === l.productId)
      if (!p) throw new ApiError(`Product ${l.productId} not found`)
      return { productId: p.id, quantity: l.quantity, unitCost: l.unitCost ?? p.unitCost }
    }),
  }
  db.purchaseOrders.push(po)
  return po
}
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob(['﻿' + content], { type }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const mockApi: Api = {
  async dashboard() {
    const now = new Date()
    const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)))
    const monthlyFlow = months.map((m) => {
      const inMonth = db.movements.filter((x) => { const d = new Date(x.createdAt); return d.getUTCFullYear() === m.getUTCFullYear() && d.getUTCMonth() === m.getUTCMonth() })
      return {
        month: m.toLocaleString('en', { month: 'short', timeZone: 'UTC' }),
        received: inMonth.filter((x) => x.type === 'Receipt').reduce((s, x) => s + x.quantity, 0),
        issued: -inMonth.filter((x) => x.type === 'Issue').reduce((s, x) => s + x.quantity, 0),
      }
    })
    const cutoff = Date.now() - 90 * 864e5
    const issued = new Map<number, number>()
    db.movements.filter((m) => m.type === 'Issue' && Date.parse(m.createdAt) >= cutoff)
      .forEach((m) => issued.set(m.productId, (issued.get(m.productId) ?? 0) - m.quantity))
    const cats = new Map<string, number>()
    db.products.forEach((p) => cats.set(p.category, (cats.get(p.category) ?? 0) + p.quantityOnHand * p.unitCost))
    const open = db.purchaseOrders.filter((p) => OPEN.includes(p.status)).map(toPo)
    const summary: DashboardSummary = {
      inventoryValue: db.products.reduce((s, p) => s + p.quantityOnHand * p.unitCost, 0),
      productCount: db.products.length,
      lowStockCount: db.products.filter((p) => p.quantityOnHand <= p.reorderLevel).length,
      outOfStockCount: db.products.filter((p) => p.quantityOnHand === 0).length,
      openOrderCount: open.length,
      openOrderValue: open.reduce((s, p) => s + p.total, 0),
      supplierCount: db.suppliers.length,
      valueByCategory: [...cats].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
      monthlyFlow,
      topIssued: [...issued].map(([id, qty]) => { const p = db.products.find((x) => x.id === id)!; return { name: p.name, value: qty * p.unitCost } })
        .sort((a, b) => b.value - a.value).slice(0, 6),
      recentActivity: [...db.movements].sort(byNewest).slice(0, 8).map(toMovement),
    }
    return delay(summary)
  },
  async products(q = {}) {
    const s = q.search?.trim().toLowerCase()
    return delay(db.products
      .filter((p) => !s || [p.name, p.sku, p.location].some((v) => v.toLowerCase().includes(s)))
      .filter((p) => !q.category || p.category === q.category)
      .filter((p) => !q.lowStock || p.quantityOnHand <= p.reorderLevel)
      .sort((a, b) => a.category.localeCompare(b.category) || a.sku.localeCompare(b.sku))
      .map(toProduct))
  },
  async categories() { return delay([...new Set(db.products.map((p) => p.category))].sort()) },
  async createProduct(input) {
    const sku = input.sku.trim().toUpperCase()
    if (db.products.some((p) => p.sku === sku)) throw new ApiError(`SKU ${sku} already exists.`)
    const p: RawProduct = { ...input, sku, id: nextId(db.products) }
    db.products.push(p)
    if (p.quantityOnHand > 0) db.movements.push({ id: nextId(db.movements), productId: p.id, type: 'Receipt', quantity: p.quantityOnHand, reference: 'Opening balance', note: 'Product created', createdAt: new Date().toISOString() })
    save(); return delay(toProduct(p))
  },
  async updateProduct(id, input) {
    const p = db.products.find((x) => x.id === id)
    if (!p) throw new ApiError('Product not found')
    const sku = input.sku.trim().toUpperCase()
    if (db.products.some((x) => x.sku === sku && x.id !== id)) throw new ApiError(`SKU ${sku} already exists.`)
    Object.assign(p, { ...input, sku, quantityOnHand: p.quantityOnHand })
    save(); return delay(toProduct(p))
  },
  async adjustStock(id, input) {
    const p = db.products.find((x) => x.id === id)
    if (!p) throw new ApiError('Product not found')
    if (input.type !== 'Adjustment' && input.quantity <= 0) throw new ApiError('Quantity must be greater than zero.')
    const delta = input.type === 'Receipt' ? input.quantity : input.type === 'Issue' ? -input.quantity : input.quantity - p.quantityOnHand
    if (p.quantityOnHand + delta < 0) throw new ApiError(`Cannot issue ${input.quantity} ${p.unit}: only ${p.quantityOnHand} on hand.`)
    p.quantityOnHand += delta
    const m: RawMovement = { id: nextId(db.movements), productId: id, type: input.type, quantity: delta, reference: input.reference?.trim() ?? '', note: input.note?.trim() ?? '', createdAt: new Date().toISOString() }
    db.movements.push(m)
    save(); return delay(toMovement(m))
  },
  async productMovements(id) { return delay(db.movements.filter((m) => m.productId === id).sort(byNewest).slice(0, 100).map(toMovement)) },
  async movements(type) { return delay(db.movements.filter((m) => !type || m.type === type).sort(byNewest).slice(0, 200).map(toMovement)) },
  async suppliers() {
    return delay(db.suppliers.map((s) => ({
      ...s, productCount: db.products.filter((p) => p.supplierId === s.id).length,
      openOrders: db.purchaseOrders.filter((p) => p.supplierId === s.id && OPEN.includes(p.status)).length,
    } as Supplier)).sort((a, b) => a.name.localeCompare(b.name)))
  },
  async createSupplier(input) {
    const s = { ...input, id: nextId(db.suppliers) }
    db.suppliers.push(s); save()
    return delay({ ...s, productCount: 0, openOrders: 0 })
  },
  async updateSupplier(id, input) {
    const s = db.suppliers.find((x) => x.id === id)
    if (!s) throw new ApiError('Supplier not found')
    Object.assign(s, input); save(); return delay(undefined)
  },
  async purchaseOrders(status) {
    return delay(db.purchaseOrders.filter((p) => !status || p.status === status)
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate)).map(toPo))
  },
  async createPurchaseOrder(input) { const po = createPo(input); save(); return delay(toPo(po)) },
  async generateReorders() {
    const groups = new Map<number, LowStockAlert[]>()
    lowStock().filter((a) => a.suggestedOrderQty > 0).forEach((a) => groups.set(a.supplierId, [...(groups.get(a.supplierId) ?? []), a]))
    const created = [...groups].map(([supplierId, items]) => createPo({
      supplierId, notes: 'Auto-generated from low-stock alerts',
      lines: items.map((a) => ({ productId: a.productId, quantity: a.suggestedOrderQty })),
    }))
    save(); return delay(created.map(toPo))
  },
  async submitPo(id) {
    const po = getPo(id)
    if (po.status !== 'Draft') throw new ApiError(`Only draft orders can be submitted (this one is ${po.status}).`)
    po.status = 'Submitted'; po.orderDate = new Date().toISOString()
    save(); return delay(toPo(po))
  },
  async receivePo(id) {
    const po = getPo(id)
    if (po.status !== 'Submitted') throw new ApiError('Only submitted orders can be received.')
    const now = new Date().toISOString()
    for (const line of po.lines) {
      const p = db.products.find((x) => x.id === line.productId)!
      p.quantityOnHand += line.quantity
      p.unitCost = line.unitCost
      db.movements.push({ id: nextId(db.movements), productId: p.id, type: 'Receipt', quantity: line.quantity, reference: po.poNumber, note: 'Received from supplier', createdAt: now })
    }
    po.status = 'Received'; po.receivedDate = now
    save(); return delay(toPo(po))
  },
  async cancelPo(id) {
    const po = getPo(id)
    if (po.status === 'Received' || po.status === 'Cancelled') throw new ApiError(`A ${po.status.toLowerCase()} order cannot be cancelled.`)
    po.status = 'Cancelled'; save(); return delay(toPo(po))
  },
  async lowStock() { return delay(lowStock()) },
  async exportInventory() {
    if (window.self !== window.top) throw new ApiError('Downloads are blocked inside this embedded preview. Open the app on its own or run it locally to export.')
    // The demo has no server, so both formats download a CSV that opens in Excel.
    const head = ['SKU', 'Product', 'Category', 'Unit', 'On Hand', 'Reorder Level', 'Unit Cost', 'Stock Value', 'Location', 'Supplier', 'Status']
    const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
    const rows = [...db.products].sort((a, b) => a.category.localeCompare(b.category) || a.sku.localeCompare(b.sku)).map((p) => [
      p.sku, p.name, p.category, p.unit, p.quantityOnHand, p.reorderLevel, p.unitCost.toFixed(2),
      (p.quantityOnHand * p.unitCost).toFixed(2), p.location, supplierName(p.supplierId),
      p.quantityOnHand === 0 ? 'Out of stock' : p.quantityOnHand <= p.reorderLevel ? 'Reorder' : 'OK',
    ].map(esc).join(','))
    download(`inventory-${new Date().toISOString().slice(0, 10)}.csv`, [head.join(','), ...rows].join('\n'), 'text/csv')
  },
  async reset() { db = fresh(); save() },
}
