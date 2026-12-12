namespace Stockyard.Api.Models;

public class Supplier
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string ContactName { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";
    public string City { get; set; } = "";
    /// <summary>Typical days between ordering and delivery.</summary>
    public int LeadTimeDays { get; set; }

    public List<Product> Products { get; set; } = new();
}

public class Product
{
    public int Id { get; set; }
    public string Sku { get; set; } = "";
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    /// <summary>Unit of measure, e.g. ea, sheet, bag, roll.</summary>
    public string Unit { get; set; } = "ea";
    public decimal UnitCost { get; set; }
    public int QuantityOnHand { get; set; }
    /// <summary>When on-hand quantity falls to or below this level, the item is flagged for reorder.</summary>
    public int ReorderLevel { get; set; }
    /// <summary>Default quantity to order when restocking.</summary>
    public int ReorderQuantity { get; set; }
    public string Location { get; set; } = "";

    public int SupplierId { get; set; }
    public Supplier? Supplier { get; set; }

    public bool IsLowStock => QuantityOnHand <= ReorderLevel;
}

public enum MovementType { Receipt, Issue, Adjustment }

/// <summary>Every change to stock is recorded as a movement, giving a full audit trail.</summary>
public class StockMovement
{
    public int Id { get; set; }
    public int ProductId { get; set; }
    public Product? Product { get; set; }
    public MovementType Type { get; set; }
    /// <summary>Signed quantity: positive adds stock, negative removes it.</summary>
    public int Quantity { get; set; }
    public string Reference { get; set; } = "";
    public string Note { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public enum PurchaseOrderStatus { Draft, Submitted, Received, Cancelled }

public class PurchaseOrder
{
    public int Id { get; set; }
    public string PoNumber { get; set; } = "";
    public int SupplierId { get; set; }
    public Supplier? Supplier { get; set; }
    public PurchaseOrderStatus Status { get; set; } = PurchaseOrderStatus.Draft;
    public DateTime OrderDate { get; set; } = DateTime.UtcNow;
    public DateTime? ExpectedDate { get; set; }
    public DateTime? ReceivedDate { get; set; }
    public string Notes { get; set; } = "";
    public List<PurchaseOrderLine> Lines { get; set; } = new();

    public decimal Total => Lines.Sum(l => l.Quantity * l.UnitCost);
}

public class PurchaseOrderLine
{
    public int Id { get; set; }
    public int PurchaseOrderId { get; set; }
    public int ProductId { get; set; }
    public Product? Product { get; set; }
    public int Quantity { get; set; }
    public decimal UnitCost { get; set; }
}
