using System.Globalization;
using System.Text;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Data;

namespace Stockyard.Api.Services;

/// <summary>Builds CSV and Excel (.xlsx) exports for inventory and purchase orders.</summary>
public class ExportService(AppDbContext db)
{
    private static readonly string[] InventoryHeaders =
        ["SKU", "Product", "Category", "Unit", "On Hand", "Reorder Level", "Unit Cost", "Stock Value", "Location", "Supplier", "Status"];

    private async Task<List<object[]>> InventoryRowsAsync() =>
        (await db.Products.AsNoTracking().Include(p => p.Supplier).OrderBy(p => p.Category).ThenBy(p => p.Sku).ToListAsync())
        .Select(p => new object[]
        {
            p.Sku, p.Name, p.Category, p.Unit, p.QuantityOnHand, p.ReorderLevel, p.UnitCost,
            p.QuantityOnHand * p.UnitCost, p.Location, p.Supplier?.Name ?? "",
            p.QuantityOnHand == 0 ? "Out of stock" : p.IsLowStock ? "Reorder" : "OK"
        }).ToList();

    public async Task<byte[]> InventoryCsvAsync()
    {
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", InventoryHeaders));
        foreach (var row in await InventoryRowsAsync())
            sb.AppendLine(string.Join(",", row.Select(Csv)));
        return Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
    }

    public async Task<byte[]> InventoryXlsxAsync()
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Inventory");
        WriteTable(ws, InventoryHeaders, await InventoryRowsAsync(), moneyCols: [7, 8]);
        var low = ws.Range(2, 11, ws.LastRowUsed()!.RowNumber(), 11);
        low.AddConditionalFormat().WhenEquals("\"Reorder\"").Fill.SetBackgroundColor(XLColor.FromHtml("#FDECC8"));
        low.AddConditionalFormat().WhenEquals("\"Out of stock\"").Fill.SetBackgroundColor(XLColor.FromHtml("#F9D0D0"));

        var orders = wb.Worksheets.Add("Purchase Orders");
        var pos = await db.PurchaseOrders.AsNoTracking().Include(p => p.Supplier).Include(p => p.Lines)
            .OrderByDescending(p => p.OrderDate).ToListAsync();
        WriteTable(orders, ["PO Number", "Supplier", "Status", "Order Date", "Expected", "Received", "Lines", "Total"],
            pos.Select(p => new object[]
            {
                p.PoNumber, p.Supplier?.Name ?? "", p.Status.ToString(), p.OrderDate.Date,
                (object?)p.ExpectedDate?.Date ?? "", (object?)p.ReceivedDate?.Date ?? "", p.Lines.Count, p.Total
            }).ToList(), moneyCols: [8]);

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    private static void WriteTable(IXLWorksheet ws, string[] headers, List<object[]> rows, int[] moneyCols)
    {
        for (var c = 0; c < headers.Length; c++) ws.Cell(1, c + 1).Value = headers[c];
        for (var r = 0; r < rows.Count; r++)
            for (var c = 0; c < rows[r].Length; c++)
                ws.Cell(r + 2, c + 1).Value = XLCellValue.FromObject(rows[r][c]);

        var header = ws.Range(1, 1, 1, headers.Length);
        header.Style.Font.Bold = true;
        header.Style.Font.FontColor = XLColor.White;
        header.Style.Fill.BackgroundColor = XLColor.FromHtml("#1F2937");
        foreach (var col in moneyCols) ws.Column(col).Style.NumberFormat.Format = "$#,##0.00";
        foreach (var col in ws.ColumnsUsed())
            if (col.Cells().Any(c => c.DataType == XLDataType.DateTime))
                col.Style.DateFormat.Format = "yyyy-mm-dd";
        ws.SheetView.FreezeRows(1);
        ws.RangeUsed()!.SetAutoFilter();
        ws.Columns().AdjustToContents();
    }

    private static string Csv(object value)
    {
        var s = value switch
        {
            decimal d => d.ToString("0.00", CultureInfo.InvariantCulture),
            IFormattable f => f.ToString(null, CultureInfo.InvariantCulture),
            _ => value?.ToString() ?? ""
        };
        return s.IndexOfAny([',', '"', '\n']) >= 0 ? $"\"{s.Replace("\"", "\"\"")}\"" : s;
    }
}
