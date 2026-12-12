using Microsoft.AspNetCore.Mvc;
using Stockyard.Api.Dtos;
using Stockyard.Api.Services;

namespace Stockyard.Api.Controllers;

[ApiController]
[Route("api")]
public class ReportsController(InventoryService inventory, ExportService export) : ControllerBase
{
    [HttpGet("dashboard")]
    public Task<DashboardSummary> Dashboard() => inventory.GetDashboardAsync();

    [HttpGet("alerts/low-stock")]
    public Task<List<LowStockAlert>> LowStock() => inventory.GetLowStockAlertsAsync();

    [HttpGet("export/inventory.csv")]
    public async Task<FileResult> InventoryCsv() =>
        File(await export.InventoryCsvAsync(), "text/csv", $"inventory-{DateTime.UtcNow:yyyy-MM-dd}.csv");

    [HttpGet("export/inventory.xlsx")]
    public async Task<FileResult> InventoryXlsx() =>
        File(await export.InventoryXlsxAsync(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"inventory-{DateTime.UtcNow:yyyy-MM-dd}.xlsx");
}
