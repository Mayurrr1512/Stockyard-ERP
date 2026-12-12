using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Data;
using Stockyard.Api.Dtos;
using Stockyard.Api.Models;
using Stockyard.Api.Services;

namespace Stockyard.Api.Controllers;

[ApiController]
[Route("api/movements")]
public class MovementsController(AppDbContext db) : ControllerBase
{
    /// <summary>Stock ledger: newest first, optionally filtered by type.</summary>
    [HttpGet]
    public async Task<List<MovementDto>> List(MovementType? type, int take = 200)
    {
        var q = db.StockMovements.AsNoTracking().Include(m => m.Product).AsQueryable();
        if (type is not null) q = q.Where(m => m.Type == type);
        return (await q.OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id)
                .Take(Math.Clamp(take, 1, 1000)).ToListAsync())
            .Select(InventoryService.ToDto).ToList();
    }
}
