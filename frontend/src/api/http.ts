import type { Api, ProductQuery } from './types'

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '') + '/api'

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const body = await res.json()
      message = body.title ?? message
      if (body.errors) message = Object.values(body.errors as Record<string, string[]>).flat().join(' ')
    } catch { /* not JSON */ }
    throw new ApiError(message)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
const put = <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(body) })

function qs(q: ProductQuery = {}) {
  const p = new URLSearchParams()
  if (q.search) p.set('search', q.search)
  if (q.category) p.set('category', q.category)
  if (q.lowStock) p.set('lowStock', 'true')
  const s = p.toString()
  return s ? `?${s}` : ''
}

export const httpApi: Api = {
  dashboard: () => request('/dashboard'),
  products: (q) => request(`/products${qs(q)}`),
  categories: () => request('/products/categories'),
  createProduct: (input) => post('/products', input),
  updateProduct: (id, input) => put(`/products/${id}`, input),
  adjustStock: (id, input) => post(`/products/${id}/adjust`, input),
  productMovements: (id) => request(`/products/${id}/movements`),
  movements: (type) => request(`/movements${type ? `?type=${type}` : ''}`),
  suppliers: () => request('/suppliers'),
  createSupplier: (input) => post('/suppliers', input),
  updateSupplier: (id, input) => put(`/suppliers/${id}`, input),
  purchaseOrders: (status) => request(`/purchase-orders${status ? `?status=${status}` : ''}`),
  createPurchaseOrder: (input) => post('/purchase-orders', input),
  generateReorders: () => post('/purchase-orders/generate-reorders'),
  submitPo: (id) => post(`/purchase-orders/${id}/submit`),
  receivePo: (id) => post(`/purchase-orders/${id}/receive`),
  cancelPo: (id) => post(`/purchase-orders/${id}/cancel`),
  lowStock: () => request('/alerts/low-stock'),
  async exportInventory(format) {
    // A plain link lets the browser handle the download with the server's filename.
    const a = document.createElement('a')
    a.href = `${BASE}/export/inventory.${format}`
    a.click()
  },
}
