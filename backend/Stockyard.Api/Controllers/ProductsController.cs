using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Data;
using Stockyard.Api.Dtos;
using Stockyard.Api.Models;
using Stockyard.Api.Services;

namespace Stockyard.Api.Controllers;

[ApiController]
[Route("api/products")]
public class ProductsController(AppDbContext db, InventoryService inventory) : ControllerBase
{
    /// <summary>List products with optional search, category filter and low-stock filter.</summary>
    [HttpGet]
    public async Task<List<ProductDto>> List(string? search, string? category, bool lowStock = false)
    {
        var q = db.Products.AsNoTracking().Include(p => p.Supplier).AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(p => p.Name.ToLower().Contains(s) || p.Sku.ToLower().Contains(s) || p.Location.ToLower().Contains(s));
        }
        if (!string.IsNullOrWhiteSpace(category)) q = q.Where(p => p.Category == category);
        if (lowStock) q = q.Where(p => p.QuantityOnHand <= p.ReorderLevel);
        var list = await q.OrderBy(p => p.Category).ThenBy(p => p.Sku).ToListAsync();
        return list.Select(InventoryService.ToDto).ToList();
    }

    [HttpGet("categories")]
    public async Task<List<string>> Categories() =>
        await db.Products.Select(p => p.Category).Distinct().OrderBy(c => c).ToListAsync();

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ProductDto>> Get(int id)
    {
        var p = await db.Products.AsNoTracking().Include(x => x.Supplier).FirstOrDefaultAsync(x => x.Id == id);
        return p is null ? NotFound() : InventoryService.ToDto(p);
    }

    [HttpPost]
    public async Task<ActionResult<ProductDto>> Create(ProductUpsert input)
    {
        if (await db.Products.AnyAsync(p => p.Sku == input.Sku))
            return ValidationProblem(Problem("SKU", $"SKU {input.Sku} already exists."));
        if (!await db.Suppliers.AnyAsync(s => s.Id == input.SupplierId))
            return ValidationProblem(Problem("SupplierId", "Supplier not found."));

        var p = new Product();
        Apply(p, input);
        db.Products.Add(p);
        await db.SaveChangesAsync();
        if (p.QuantityOnHand > 0)
            db.StockMovements.Add(new StockMovement { ProductId = p.Id, Type = MovementType.Receipt,
                Quantity = p.QuantityOnHand, Reference = "Opening balance", Note = "Product created" });
        await db.SaveChangesAsync();
        await db.Entry(p).Reference(x => x.Supplier).LoadAsync();
        return CreatedAtAction(nameof(Get), new { id = p.Id }, InventoryService.ToDto(p));
    }

    /// <summary>Update product details. On-hand quantity is changed through stock adjustments, not here.</summary>
    [HttpPut("{id:int}")]
    public async Task<ActionResult<ProductDto>> Update(int id, ProductUpsert input)
    {
        var p = await db.Products.FindAsync(id);
        if (p is null) return NotFound();
        if (await db.Products.AnyAsync(x => x.Sku == input.Sku && x.Id != id))
            return ValidationProblem(Problem("SKU", $"SKU {input.Sku} already exists."));
        var qty = p.QuantityOnHand;
        Apply(p, input);
        p.QuantityOnHand = qty;
        await db.SaveChangesAsync();
        await db.Entry(p).Reference(x => x.Supplier).LoadAsync();
        return InventoryService.ToDto(p);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var p = await db.Products.FindAsync(id);
        if (p is null) return NotFound();
        if (await db.PurchaseOrderLines.AnyAsync(l => l.ProductId == id))
            throw new BusinessRuleException("This product is on purchase orders and can't be deleted.");
        db.StockMovements.RemoveRange(db.StockMovements.Where(m => m.ProductId == id));
        db.Products.Remove(p);
        await db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>Receive, issue to a job, or set a counted quantity (cycle count).</summary>
    [HttpPost("{id:int}/adjust")]
    public async Task<ActionResult<MovementDto>> Adjust(int id, StockAdjustment input)
    {
        var m = await inventory.AdjustStockAsync(id, input);
        await db.Entry(m).Reference(x => x.Product).LoadAsync();
        return InventoryService.ToDto(m);
    }

    [HttpGet("{id:int}/movements")]
    public async Task<List<MovementDto>> Movements(int id) =>
        (await db.StockMovements.AsNoTracking().Include(m => m.Product).Where(m => m.ProductId == id)
            .OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id).Take(100).ToListAsync())
        .Select(InventoryService.ToDto).ToList();

    private static void Apply(Product p, ProductUpsert i)
    {
        p.Sku = i.Sku.Trim().ToUpperInvariant(); p.Name = i.Name.Trim(); p.Category = i.Category.Trim();
        p.Unit = i.Unit.Trim(); p.UnitCost = i.UnitCost; p.QuantityOnHand = i.QuantityOnHand;
        p.ReorderLevel = i.ReorderLevel; p.ReorderQuantity = i.ReorderQuantity;
        p.Location = i.Location?.Trim() ?? ""; p.SupplierId = i.SupplierId;
    }

    private static Microsoft.AspNetCore.Mvc.ModelBinding.ModelStateDictionary Problem(string key, string msg)
    {
        var ms = new Microsoft.AspNetCore.Mvc.ModelBinding.ModelStateDictionary();
        ms.AddModelError(key, msg);
        return ms;
    }
}
