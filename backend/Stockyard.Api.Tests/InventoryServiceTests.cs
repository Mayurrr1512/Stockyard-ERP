using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Data;
using Stockyard.Api.Dtos;
using Stockyard.Api.Models;
using Stockyard.Api.Services;

namespace Stockyard.Api.Tests;

public class InventoryServiceTests : IDisposable
{
    private readonly SqliteConnection _conn;
    private readonly AppDbContext _db;
    private readonly InventoryService _svc;

    public InventoryServiceTests()
    {
        // Real SQLite engine in memory, so constraints and queries behave like production.
        _conn = new SqliteConnection("Data Source=:memory:");
        _conn.Open();
        _db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_conn).Options);
        _db.Database.EnsureCreated();

        _db.Suppliers.AddRange(
            new Supplier { Id = 1, Name = "Prairie Timber", LeadTimeDays = 5 },
            new Supplier { Id = 2, Name = "Summit Fastener", LeadTimeDays = 2 });
        _db.Products.AddRange(
            new Product { Id = 1, Sku = "LUM-2X4", Name = "2x4 Stud", Category = "Lumber", UnitCost = 5m, QuantityOnHand = 100, ReorderLevel = 50, ReorderQuantity = 200, SupplierId = 1 },
            new Product { Id = 2, Sku = "LUM-OSB", Name = "OSB Sheet", Category = "Lumber", UnitCost = 20m, QuantityOnHand = 10, ReorderLevel = 40, ReorderQuantity = 80, SupplierId = 1 },
            new Product { Id = 3, Sku = "FAS-NAIL", Name = "Nails", Category = "Fasteners", UnitCost = 60m, QuantityOnHand = 0, ReorderLevel = 5, ReorderQuantity = 20, SupplierId = 2 });
        _db.SaveChanges();
        _svc = new InventoryService(_db);
    }

    public void Dispose() { _db.Dispose(); _conn.Dispose(); }

    [Fact]
    public async Task Issue_reduces_stock_and_records_negative_movement()
    {
        var m = await _svc.AdjustStockAsync(1, new StockAdjustment(MovementType.Issue, 30, "JOB-1", null));

        Assert.Equal(-30, m.Quantity);
        Assert.Equal(70, (await _db.Products.FindAsync(1))!.QuantityOnHand);
    }

    [Fact]
    public async Task Issue_more_than_on_hand_is_rejected()
    {
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.AdjustStockAsync(1, new StockAdjustment(MovementType.Issue, 101, null, null)));

        Assert.Contains("only 100 on hand", ex.Message);
        Assert.Equal(100, (await _db.Products.FindAsync(1))!.QuantityOnHand);
    }

    [Fact]
    public async Task Cycle_count_adjustment_sets_quantity_and_records_variance()
    {
        var m = await _svc.AdjustStockAsync(1, new StockAdjustment(MovementType.Adjustment, 94, "Count", null));

        Assert.Equal(-6, m.Quantity);
        Assert.Equal(94, (await _db.Products.FindAsync(1))!.QuantityOnHand);
    }

    [Fact]
    public async Task Low_stock_alerts_rank_out_of_stock_first()
    {
        var alerts = await _svc.GetLowStockAlertsAsync();

        Assert.Equal(["FAS-NAIL", "LUM-OSB"], alerts.Select(a => a.Sku));
        Assert.Equal("critical", alerts[0].Severity);
        Assert.Equal("high", alerts[1].Severity);
    }

    [Fact]
    public async Task Generate_reorders_creates_one_draft_per_supplier_and_skips_items_on_order()
    {
        var drafts = await _svc.GenerateReorderDraftsAsync();
        Assert.Equal(2, drafts.Count);
        Assert.All(drafts, d => Assert.Equal(PurchaseOrderStatus.Draft, d.Status));

        // Everything is now on order, so a second run creates nothing.
        Assert.Empty(await _svc.GenerateReorderDraftsAsync());
    }

    [Fact]
    public async Task Receiving_a_submitted_po_adds_stock_and_closes_it()
    {
        var po = await _svc.CreatePurchaseOrderAsync(new PurchaseOrderCreate(1, null, null,
            [new PoLineInput(2, 80, 18.50m)]));
        await _svc.SubmitAsync(po.Id);

        var received = await _svc.ReceiveAsync(po.Id);

        var osb = await _db.Products.FindAsync(2);
        Assert.Equal(PurchaseOrderStatus.Received, received.Status);
        Assert.Equal(90, osb!.QuantityOnHand);
        Assert.Equal(18.50m, osb.UnitCost);
        Assert.True(await _db.StockMovements.AnyAsync(m => m.Reference == po.PoNumber && m.Quantity == 80));
    }

    [Fact]
    public async Task Draft_po_cannot_be_received()
    {
        var po = await _svc.CreatePurchaseOrderAsync(new PurchaseOrderCreate(2, null, null, [new PoLineInput(3, 20, null)]));

        await Assert.ThrowsAsync<BusinessRuleException>(() => _svc.ReceiveAsync(po.Id));
    }

    [Fact]
    public async Task Po_numbers_are_sequential()
    {
        var a = await _svc.CreatePurchaseOrderAsync(new PurchaseOrderCreate(1, null, null, [new PoLineInput(1, 1, null)]));
        var b = await _svc.CreatePurchaseOrderAsync(new PurchaseOrderCreate(1, null, null, [new PoLineInput(1, 1, null)]));

        Assert.EndsWith("0001", a.PoNumber);
        Assert.EndsWith("0002", b.PoNumber);
    }
}
