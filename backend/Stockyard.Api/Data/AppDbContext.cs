using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Models;

namespace Stockyard.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Supplier> Suppliers => Set<Supplier>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<StockMovement> StockMovements => Set<StockMovement>();
    public DbSet<PurchaseOrder> PurchaseOrders => Set<PurchaseOrder>();
    public DbSet<PurchaseOrderLine> PurchaseOrderLines => Set<PurchaseOrderLine>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Product>(e =>
        {
            e.HasIndex(p => p.Sku).IsUnique();
            e.Property(p => p.Sku).HasMaxLength(40).IsRequired();
            e.Property(p => p.Name).HasMaxLength(200).IsRequired();
            e.Property(p => p.UnitCost).HasPrecision(18, 2);
            e.Ignore(p => p.IsLowStock);
            e.HasOne(p => p.Supplier).WithMany(s => s.Products).HasForeignKey(p => p.SupplierId)
             .OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Supplier>(e => e.Property(s => s.Name).HasMaxLength(200).IsRequired());

        b.Entity<StockMovement>(e =>
        {
            e.Property(m => m.Type).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(m => m.CreatedAt);
        });

        b.Entity<PurchaseOrder>(e =>
        {
            e.HasIndex(p => p.PoNumber).IsUnique();
            e.Property(p => p.Status).HasConversion<string>().HasMaxLength(20);
            e.Ignore(p => p.Total);
            e.HasMany(p => p.Lines).WithOne().HasForeignKey(l => l.PurchaseOrderId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<PurchaseOrderLine>(e => e.Property(l => l.UnitCost).HasPrecision(18, 2));
    }
}
