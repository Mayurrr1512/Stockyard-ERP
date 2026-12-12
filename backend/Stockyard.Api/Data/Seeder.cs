using System.Text.Json;
using System.Text.Json.Serialization;
using Stockyard.Api.Models;

namespace Stockyard.Api.Data;

/// <summary>
/// Loads construction-materials demo data from seed-data.json.
/// Dates in the file are stored as "days ago" so the dashboard always shows recent activity.
/// The same JSON file powers the frontend's offline demo mode.
/// </summary>
public static class Seeder
{
    public static void Seed(AppDbContext db, string jsonPath)
    {
        if (db.Products.Any()) return;

        var data = JsonSerializer.Deserialize<SeedFile>(File.ReadAllText(jsonPath), new JsonSerializerOptions
        {
            PropertyNameCaseInsensitive = true,
            Converters = { new JsonStringEnumConverter() }
        }) ?? throw new InvalidOperationException("Seed file is empty");

        var today = DateTime.UtcNow.Date.AddHours(9);
        DateTime Ago(int days) => today.AddDays(-days);

        db.Suppliers.AddRange(data.Suppliers);
        db.Products.AddRange(data.Products);
        db.StockMovements.AddRange(data.Movements.Select(m => new StockMovement
        {
            Id = m.Id, ProductId = m.ProductId, Type = m.Type, Quantity = m.Quantity,
            Reference = m.Reference, Note = m.Note, CreatedAt = Ago(m.DaysAgo)
        }));
        db.PurchaseOrders.AddRange(data.PurchaseOrders.Select(p => new PurchaseOrder
        {
            Id = p.Id, PoNumber = p.PoNumber, SupplierId = p.SupplierId, Status = p.Status, Notes = p.Notes,
            OrderDate = Ago(p.OrderDaysAgo),
            ExpectedDate = p.ExpectedDaysAgo is int e ? Ago(e) : null,
            ReceivedDate = p.ReceivedDaysAgo is int r ? Ago(r) : null,
            Lines = p.Lines.Select(l => new PurchaseOrderLine
                { ProductId = l.ProductId, Quantity = l.Quantity, UnitCost = l.UnitCost }).ToList()
        }));
        db.SaveChanges();
    }

    private record SeedFile(List<Supplier> Suppliers, List<Product> Products,
        List<SeedMovement> Movements, List<SeedPo> PurchaseOrders);
    private record SeedMovement(int Id, int ProductId, MovementType Type, int Quantity,
        string Reference, string Note, int DaysAgo);
    private record SeedPo(int Id, string PoNumber, int SupplierId, PurchaseOrderStatus Status,
        int OrderDaysAgo, int? ExpectedDaysAgo, int? ReceivedDaysAgo, string Notes, List<SeedLine> Lines);
    private record SeedLine(int ProductId, int Quantity, decimal UnitCost);
}
