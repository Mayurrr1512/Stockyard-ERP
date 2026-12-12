using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Data;
using Stockyard.Api.Dtos;
using Stockyard.Api.Models;

namespace Stockyard.Api.Services;

/// <summary>Thrown when a request breaks a business rule. Returned to the client as HTTP 400.</summary>
public class BusinessRuleException(string message) : Exception(message);

/// <summary>
/// Core ERP logic: stock adjustments, low-stock detection, purchase order lifecycle
/// and automatic reorder generation. Controllers stay thin and call into this class.
/// </summary>
public class InventoryService(AppDbContext db)
{
    private static readonly PurchaseOrderStatus[] OpenStatuses = [PurchaseOrderStatus.Draft, PurchaseOrderStatus.Submitted];

    // ---------- Stock ----------

    public async Task<StockMovement> AdjustStockAsync(int productId, StockAdjustment input)
    {
        var product = await db.Products.FindAsync(productId)
            ?? throw new KeyNotFoundException($"Product {productId} not found");

        if (input.Type != MovementType.Adjustment && input.Quantity <= 0)
            throw new BusinessRuleException("Quantity must be greater than zero.");

        var delta = input.Type switch
        {
            MovementType.Receipt => input.Quantity,
            MovementType.Issue => -input.Quantity,
            // Adjustments set the counted quantity (cycle count) and record the variance.
            MovementType.Adjustment => input.Quantity - product.QuantityOnHand,
            _ => throw new BusinessRuleException("Unknown movement type")
        };

        if (product.QuantityOnHand + delta < 0)
            throw new BusinessRuleException(
                $"Cannot issue {input.Quantity} {product.Unit}: only {product.QuantityOnHand} on hand.");

        product.QuantityOnHand += delta;
        var movement = new StockMovement
        {
            ProductId = product.Id,
            Type = input.Type,
            Quantity = delta,
            Reference = input.Reference?.Trim() ?? "",
            Note = input.Note?.Trim() ?? "",
            CreatedAt = DateTime.UtcNow
        };
        db.StockMovements.Add(movement);
        await db.SaveChangesAsync();
        return movement;
    }

    // ---------- Alerts ----------

    public async Task<List<LowStockAlert>> GetLowStockAlertsAsync()
    {
        var onOrder = await OnOrderByProductAsync();
        var low = await db.Products.Include(p => p.Supplier)
            .Where(p => p.QuantityOnHand <= p.ReorderLevel)
            .ToListAsync();

        return low
            .Select(p =>
            {
                var ordered = onOrder.GetValueOrDefault(p.Id);
                var severity = p.QuantityOnHand == 0 ? "critical"
                    : p.QuantityOnHand <= p.ReorderLevel / 2 ? "high" : "low";
                return new LowStockAlert(p.Id, p.Sku, p.Name, p.Category, p.Unit, p.QuantityOnHand,
                    p.ReorderLevel, Math.Max(0, p.ReorderQuantity - ordered), p.SupplierId,
                    p.Supplier?.Name ?? "", ordered, severity);
            })
            .OrderBy(a => a.Severity switch { "critical" => 0, "high" => 1, _ => 2 })
            .ThenBy(a => (double)a.QuantityOnHand / Math.Max(1, a.ReorderLevel))
            .ToList();
    }

    private async Task<Dictionary<int, int>> OnOrderByProductAsync() =>
        await db.PurchaseOrderLines
            .Where(l => db.PurchaseOrders.Any(po => po.Id == l.PurchaseOrderId && OpenStatuses.Contains(po.Status)))
            .GroupBy(l => l.ProductId)
            .Select(g => new { g.Key, Qty = g.Sum(l => l.Quantity) })
            .ToDictionaryAsync(x => x.Key, x => x.Qty);

    // ---------- Purchase orders ----------

    public async Task<PurchaseOrder> CreatePurchaseOrderAsync(PurchaseOrderCreate input)
    {
        var supplier = await db.Suppliers.FindAsync(input.SupplierId)
            ?? throw new BusinessRuleException("Supplier not found");
        if (input.Lines.Count == 0) throw new BusinessRuleException("A purchase order needs at least one line.");

        var ids = input.Lines.Select(l => l.ProductId).ToList();
        var products = await db.Products.Where(p => ids.Contains(p.Id)).ToDictionaryAsync(p => p.Id);

        var po = new PurchaseOrder
        {
            PoNumber = await NextPoNumberAsync(),
            SupplierId = supplier.Id,
            Status = PurchaseOrderStatus.Draft,
            OrderDate = DateTime.UtcNow,
            ExpectedDate = input.ExpectedDate ?? DateTime.UtcNow.Date.AddDays(supplier.LeadTimeDays),
            Notes = input.Notes?.Trim() ?? ""
        };
        foreach (var line in input.Lines)
        {
            if (!products.TryGetValue(line.ProductId, out var p))
                throw new BusinessRuleException($"Product {line.ProductId} not found");
            po.Lines.Add(new PurchaseOrderLine { ProductId = p.Id, Quantity = line.Quantity, UnitCost = line.UnitCost ?? p.UnitCost });
        }
        db.PurchaseOrders.Add(po);
        await db.SaveChangesAsync();
        return po;
    }

    /// <summary>Creates one draft PO per supplier covering every low-stock item not already on order.</summary>
    public async Task<List<PurchaseOrder>> GenerateReorderDraftsAsync()
    {
        var alerts = (await GetLowStockAlertsAsync()).Where(a => a.SuggestedOrderQty > 0).ToList();
        var created = new List<PurchaseOrder>();
        foreach (var group in alerts.GroupBy(a => a.SupplierId))
        {
            created.Add(await CreatePurchaseOrderAsync(new PurchaseOrderCreate(
                group.Key, null, "Auto-generated from low-stock alerts",
                group.Select(a => new PoLineInput(a.ProductId, a.SuggestedOrderQty, null)).ToList())));
        }
        return created;
    }

    public async Task<PurchaseOrder> SubmitAsync(int id)
    {
        var po = await LoadPoAsync(id);
        if (po.Status != PurchaseOrderStatus.Draft)
            throw new BusinessRuleException($"Only draft orders can be submitted (this one is {po.Status}).");
        po.Status = PurchaseOrderStatus.Submitted;
        po.OrderDate = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return po;
    }

    /// <summary>Receives every line into stock and writes a Receipt movement for each.</summary>
    public async Task<PurchaseOrder> ReceiveAsync(int id)
    {
        var po = await LoadPoAsync(id);
        if (po.Status != PurchaseOrderStatus.Submitted)
            throw new BusinessRuleException("Only submitted orders can be received.");

        await using var tx = db.Database.IsRelational() ? await db.Database.BeginTransactionAsync() : null;
        foreach (var line in po.Lines)
        {
            var product = await db.Products.FindAsync(line.ProductId)
                ?? throw new BusinessRuleException($"Product {line.ProductId} no longer exists");
            product.QuantityOnHand += line.Quantity;
            product.UnitCost = line.UnitCost; // last-cost costing
            db.StockMovements.Add(new StockMovement
            {
                ProductId = product.Id, Type = MovementType.Receipt, Quantity = line.Quantity,
                Reference = po.PoNumber, Note = "Received from supplier", CreatedAt = DateTime.UtcNow
            });
        }
        po.Status = PurchaseOrderStatus.Received;
        po.ReceivedDate = DateTime.UtcNow;
        await db.SaveChangesAsync();
        if (tx is not null) await tx.CommitAsync();
        return po;
    }

    public async Task<PurchaseOrder> CancelAsync(int id)
    {
        var po = await LoadPoAsync(id);
        if (po.Status is PurchaseOrderStatus.Received or PurchaseOrderStatus.Cancelled)
            throw new BusinessRuleException($"A {po.Status.ToString().ToLower()} order cannot be cancelled.");
        po.Status = PurchaseOrderStatus.Cancelled;
        await db.SaveChangesAsync();
        return po;
    }

    private async Task<PurchaseOrder> LoadPoAsync(int id) =>
        await db.PurchaseOrders.Include(p => p.Lines).FirstOrDefaultAsync(p => p.Id == id)
        ?? throw new KeyNotFoundException($"Purchase order {id} not found");

    private async Task<string> NextPoNumberAsync()
    {
        var year = DateTime.UtcNow.Year;
        var prefix = $"PO-{year}-";
        var numbers = await db.PurchaseOrders.Where(p => p.PoNumber.StartsWith(prefix))
            .Select(p => p.PoNumber).ToListAsync();
        var max = numbers.Select(n => int.TryParse(n[prefix.Length..], out var x) ? x : 0).DefaultIfEmpty(0).Max();
        return $"{prefix}{max + 1:D4}";
    }

    // ---------- Dashboard ----------

    public async Task<DashboardSummary> GetDashboardAsync()
    {
        var products = await db.Products.AsNoTracking().ToListAsync();
        var openPos = await db.PurchaseOrders.AsNoTracking().Include(p => p.Lines)
            .Where(p => OpenStatuses.Contains(p.Status)).ToListAsync();

        var since = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-5);
        var movements = await db.StockMovements.AsNoTracking()
            .Where(m => m.CreatedAt >= since).ToListAsync();

        var monthly = Enumerable.Range(0, 6).Select(i => since.AddMonths(i)).Select(month =>
        {
            var inMonth = movements.Where(m => m.CreatedAt.Year == month.Year && m.CreatedAt.Month == month.Month).ToList();
            return new MonthlyFlow(month.ToString("MMM"),
                inMonth.Where(m => m.Type == MovementType.Receipt).Sum(m => m.Quantity),
                -inMonth.Where(m => m.Type == MovementType.Issue).Sum(m => m.Quantity));
        }).ToList();

        var productById = products.ToDictionary(p => p.Id);
        var topIssued = movements.Where(m => m.Type == MovementType.Issue && m.CreatedAt >= DateTime.UtcNow.AddDays(-90))
            .GroupBy(m => m.ProductId)
            .Select(g => new NameValue(productById[g.Key].Name, -g.Sum(m => m.Quantity * productById[g.Key].UnitCost)))
            .OrderByDescending(x => x.Value).Take(6).ToList();

        var recent = await db.StockMovements.AsNoTracking().Include(m => m.Product)
            .OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id).Take(8)
            .Select(m => ToDto(m)).ToListAsync();

        return new DashboardSummary(
            InventoryValue: products.Sum(p => p.QuantityOnHand * p.UnitCost),
            ProductCount: products.Count,
            LowStockCount: products.Count(p => p.IsLowStock),
            OutOfStockCount: products.Count(p => p.QuantityOnHand == 0),
            OpenOrderCount: openPos.Count,
            OpenOrderValue: openPos.Sum(p => p.Total),
            SupplierCount: await db.Suppliers.CountAsync(),
            ValueByCategory: products.GroupBy(p => p.Category)
                .Select(g => new NameValue(g.Key, g.Sum(p => p.QuantityOnHand * p.UnitCost)))
                .OrderByDescending(x => x.Value).ToList(),
            MonthlyFlow: monthly,
            TopIssued: topIssued,
            RecentActivity: recent);
    }

    // ---------- Mapping ----------

    public static ProductDto ToDto(Product p) => new(p.Id, p.Sku, p.Name, p.Category, p.Unit, p.UnitCost,
        p.QuantityOnHand, p.ReorderLevel, p.ReorderQuantity, p.Location, p.SupplierId, p.Supplier?.Name ?? "",
        p.QuantityOnHand * p.UnitCost, p.QuantityOnHand <= p.ReorderLevel);

    public static MovementDto ToDto(StockMovement m) => new(m.Id, m.ProductId, m.Product?.Sku ?? "",
        m.Product?.Name ?? "", m.Type.ToString(), m.Quantity, m.Reference, m.Note, m.CreatedAt);

    public static PurchaseOrderDto ToDto(PurchaseOrder po) => new(po.Id, po.PoNumber, po.SupplierId,
        po.Supplier?.Name ?? "", po.Status.ToString(), po.OrderDate, po.ExpectedDate, po.ReceivedDate, po.Notes,
        po.Total, po.Lines.Select(l => new PoLineDto(l.ProductId, l.Product?.Sku ?? "", l.Product?.Name ?? "",
            l.Product?.Unit ?? "", l.Quantity, l.UnitCost, l.Quantity * l.UnitCost)).ToList());
}
