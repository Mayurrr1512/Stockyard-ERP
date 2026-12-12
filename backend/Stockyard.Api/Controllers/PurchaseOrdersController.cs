using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Data;
using Stockyard.Api.Dtos;
using Stockyard.Api.Models;
using Stockyard.Api.Services;

namespace Stockyard.Api.Controllers;

[ApiController]
[Route("api/purchase-orders")]
public class PurchaseOrdersController(AppDbContext db, InventoryService inventory) : ControllerBase
{
    [HttpGet]
    public async Task<List<PurchaseOrderDto>> List(PurchaseOrderStatus? status)
    {
        var q = Query();
        if (status is not null) q = q.Where(p => p.Status == status);
        return (await q.OrderByDescending(p => p.OrderDate).ToListAsync()).Select(InventoryService.ToDto).ToList();
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<PurchaseOrderDto>> Get(int id)
    {
        var po = await Query().FirstOrDefaultAsync(p => p.Id == id);
        return po is null ? NotFound() : InventoryService.ToDto(po);
    }

    [HttpPost]
    public async Task<ActionResult<PurchaseOrderDto>> Create(PurchaseOrderCreate input)
    {
        var po = await inventory.CreatePurchaseOrderAsync(input);
        return CreatedAtAction(nameof(Get), new { id = po.Id }, await Reload(po.Id));
    }

    /// <summary>Create one draft PO per supplier for every low-stock item.</summary>
    [HttpPost("generate-reorders")]
    public async Task<List<PurchaseOrderDto>> GenerateReorders()
    {
        var created = await inventory.GenerateReorderDraftsAsync();
        var result = new List<PurchaseOrderDto>();
        foreach (var po in created) result.Add(await Reload(po.Id));
        return result;
    }

    [HttpPost("{id:int}/submit")]
    public async Task<PurchaseOrderDto> Submit(int id) => await Reload((await inventory.SubmitAsync(id)).Id);

    [HttpPost("{id:int}/receive")]
    public async Task<PurchaseOrderDto> Receive(int id) => await Reload((await inventory.ReceiveAsync(id)).Id);

    [HttpPost("{id:int}/cancel")]
    public async Task<PurchaseOrderDto> Cancel(int id) => await Reload((await inventory.CancelAsync(id)).Id);

    private IQueryable<PurchaseOrder> Query() => db.PurchaseOrders.AsNoTracking()
        .Include(p => p.Supplier).Include(p => p.Lines).ThenInclude(l => l.Product);

    private async Task<PurchaseOrderDto> Reload(int id) => InventoryService.ToDto(await Query().FirstAsync(p => p.Id == id));
}
