export type MovementType = 'Receipt' | 'Issue' | 'Adjustment'
export type PoStatus = 'Draft' | 'Submitted' | 'Received' | 'Cancelled'
export type Severity = 'critical' | 'high' | 'low'

export interface Product {
  id: number
  sku: string
  name: string
  category: string
  unit: string
  unitCost: number
  quantityOnHand: number
  reorderLevel: number
  reorderQuantity: number
  location: string
  supplierId: number
  supplierName: string
  stockValue: number
  isLowStock: boolean
}

export type ProductInput = Omit<Product, 'id' | 'supplierName' | 'stockValue' | 'isLowStock'>

export interface Movement {
  id: number
  productId: number
  sku: string
  productName: string
  type: MovementType
  quantity: number
  reference: string
  note: string
  createdAt: string
}

export interface StockAdjustment {
  type: MovementType
  quantity: number
  reference?: string
  note?: string
}

export interface Supplier {
  id: number
  name: string
  contactName: string
  email: string
  phone: string
  city: string
  leadTimeDays: number
  productCount: number
  openOrders: number
}

export type SupplierInput = Omit<Supplier, 'id' | 'productCount' | 'openOrders'>

export interface PoLine {
  productId: number
  sku: string
  productName: string
  unit: string
  quantity: number
  unitCost: number
  lineTotal: number
}

export interface PurchaseOrder {
  id: number
  poNumber: string
  supplierId: number
  supplierName: string
  status: PoStatus
  orderDate: string
  expectedDate: string | null
  receivedDate: string | null
  notes: string
  total: number
  lines: PoLine[]
}

export interface PurchaseOrderInput {
  supplierId: number
  expectedDate?: string | null
  notes?: string
  lines: { productId: number; quantity: number; unitCost?: number | null }[]
}

export interface LowStockAlert {
  productId: number
  sku: string
  name: string
  category: string
  unit: string
  quantityOnHand: number
  reorderLevel: number
  suggestedOrderQty: number
  supplierId: number
  supplierName: string
  onOrder: number
  severity: Severity
}

export interface NameValue { name: string; value: number }
export interface MonthlyFlow { month: string; received: number; issued: number }

export interface DashboardSummary {
  inventoryValue: number
  productCount: number
  lowStockCount: number
  outOfStockCount: number
  openOrderCount: number
  openOrderValue: number
  supplierCount: number
  valueByCategory: NameValue[]
  monthlyFlow: MonthlyFlow[]
  topIssued: NameValue[]
  recentActivity: Movement[]
}

export interface ProductQuery { search?: string; category?: string; lowStock?: boolean }

/** Everything the UI needs. Implemented by the HTTP client and by the in-browser demo store. */
export interface Api {
  dashboard(): Promise<DashboardSummary>
  products(q?: ProductQuery): Promise<Product[]>
  categories(): Promise<string[]>
  createProduct(input: ProductInput): Promise<Product>
  updateProduct(id: number, input: ProductInput): Promise<Product>
  adjustStock(id: number, input: StockAdjustment): Promise<Movement>
  productMovements(id: number): Promise<Movement[]>
  movements(type?: MovementType): Promise<Movement[]>
  suppliers(): Promise<Supplier[]>
  createSupplier(input: SupplierInput): Promise<Supplier>
  updateSupplier(id: number, input: SupplierInput): Promise<void>
  purchaseOrders(status?: PoStatus): Promise<PurchaseOrder[]>
  createPurchaseOrder(input: PurchaseOrderInput): Promise<PurchaseOrder>
  generateReorders(): Promise<PurchaseOrder[]>
  submitPo(id: number): Promise<PurchaseOrder>
  receivePo(id: number): Promise<PurchaseOrder>
  cancelPo(id: number): Promise<PurchaseOrder>
  lowStock(): Promise<LowStockAlert[]>
  exportInventory(format: 'csv' | 'xlsx'): Promise<void>
  reset?(): Promise<void>
}
