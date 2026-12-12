using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Data;
using Stockyard.Api.Dtos;
using Stockyard.Api.Models;
using Stockyard.Api.Services;

namespace Stockyard.Api.Controllers;

[ApiController]
[Route("api/suppliers")]
public class SuppliersController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<List<SupplierDto>> List() =>
        await db.Suppliers.AsNoTracking().OrderBy(s => s.Name)
            .Select(s => new SupplierDto(s.Id, s.Name, s.ContactName, s.Email, s.Phone, s.City, s.LeadTimeDays,
                s.Products.Count,
                db.PurchaseOrders.Count(p => p.SupplierId == s.Id &&
                    (p.Status == PurchaseOrderStatus.Draft || p.Status == PurchaseOrderStatus.Submitted))))
            .ToListAsync();

    [HttpPost]
    public async Task<ActionResult<SupplierDto>> Create(SupplierUpsert input)
    {
        var s = new Supplier();
        Apply(s, input);
        db.Suppliers.Add(s);
        await db.SaveChangesAsync();
        return Created($"/api/suppliers/{s.Id}", new SupplierDto(s.Id, s.Name, s.ContactName, s.Email, s.Phone, s.City, s.LeadTimeDays, 0, 0));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, SupplierUpsert input)
    {
        var s = await db.Suppliers.FindAsync(id);
        if (s is null) return NotFound();
        Apply(s, input);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var s = await db.Suppliers.FindAsync(id);
        if (s is null) return NotFound();
        if (await db.Products.AnyAsync(p => p.SupplierId == id) || await db.PurchaseOrders.AnyAsync(p => p.SupplierId == id))
            throw new BusinessRuleException("This supplier still has products or purchase orders.");
        db.Suppliers.Remove(s);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private static void Apply(Supplier s, SupplierUpsert i)
    {
        s.Name = i.Name.Trim(); s.ContactName = i.ContactName?.Trim() ?? ""; s.Email = i.Email?.Trim() ?? "";
        s.Phone = i.Phone?.Trim() ?? ""; s.City = i.City?.Trim() ?? ""; s.LeadTimeDays = i.LeadTimeDays;
    }
}
