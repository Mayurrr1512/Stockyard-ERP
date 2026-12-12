using System.ComponentModel.DataAnnotations;
using Stockyard.Api.Models;

namespace Stockyard.Api.Dtos;

public record ProductDto(int Id, string Sku, string Name, string Category, string Unit, decimal UnitCost,
    int QuantityOnHand, int ReorderLevel, int ReorderQuantity, string Location, int SupplierId,
    string SupplierName, decimal StockValue, bool IsLowStock);

public record ProductUpsert(
    [Required, StringLength(40)] string Sku,
    [Required, StringLength(200)] string Name,
    [Required] string Category,
    [Required] string Unit,
    [Range(0, 1_000_000)] decimal UnitCost,
    [Range(0, int.MaxValue)] int QuantityOnHand,
    [Range(0, int.MaxValue)] int ReorderLevel,
    [Range(1, int.MaxValue)] int ReorderQuantity,
    string Location,
    int SupplierId);

public record StockAdjustment(
    [Required] MovementType Type,
    /// <summary>For Receipt/Issue: units moved. For Adjustment: the counted quantity on hand.</summary>
    [Range(0, 1_000_000)] int Quantity,
    string? Reference,
    string? Note);

public record MovementDto(int Id, int ProductId, string Sku, string ProductName, string Type, int Quantity,
    string Reference, string Note, DateTime CreatedAt);

public record SupplierDto(int Id, string Name, string ContactName, string Email, string Phone, string City,
    int LeadTimeDays, int ProductCount, int OpenOrders);

public record SupplierUpsert(
    [Required, StringLength(200)] string Name,
    string ContactName,
    [EmailAddress] string Email,
    string Phone,
    string City,
    [Range(0, 365)] int LeadTimeDays);

public record PoLineDto(int ProductId, string Sku, string ProductName, string Unit, int Quantity, decimal UnitCost, decimal LineTotal);

public record PurchaseOrderDto(int Id, string PoNumber, int SupplierId, string SupplierName, string Status,
    DateTime OrderDate, DateTime? ExpectedDate, DateTime? ReceivedDate, string Notes, decimal Total,
    List<PoLineDto> Lines);

public record PoLineInput([Range(1, int.MaxValue)] int ProductId, [Range(1, 1_000_000)] int Quantity, decimal? UnitCost);

public record PurchaseOrderCreate(
    [Range(1, int.MaxValue)] int SupplierId,
    DateTime? ExpectedDate,
    string? Notes,
    [MinLength(1)] List<PoLineInput> Lines);

public record LowStockAlert(int ProductId, string Sku, string Name, string Category, string Unit,
    int QuantityOnHand, int ReorderLevel, int SuggestedOrderQty, int SupplierId, string SupplierName,
    int OnOrder, string Severity);

public record NameValue(string Name, decimal Value);
public record MonthlyFlow(string Month, int Received, int Issued);

public record DashboardSummary(
    decimal InventoryValue, int ProductCount, int LowStockCount, int OutOfStockCount,
    int OpenOrderCount, decimal OpenOrderValue, int SupplierCount,
    List<NameValue> ValueByCategory, List<MonthlyFlow> MonthlyFlow,
    List<NameValue> TopIssued, List<MovementDto> RecentActivity);
