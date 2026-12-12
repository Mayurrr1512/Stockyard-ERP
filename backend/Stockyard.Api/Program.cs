using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Stockyard.Api.Data;
using Stockyard.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Default") ?? "Data Source=stockyard.db"));
builder.Services.AddScoped<InventoryService>();
builder.Services.AddScoped<ExportService>();

builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddProblemDetails();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c => c.SwaggerDoc("v1", new() { Title = "Stockyard ERP API", Version = "v1" }));

var allowedOrigins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:5173"];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

// Map business-rule and not-found errors to clean RFC 7807 problem responses.
app.UseExceptionHandler(errorApp => errorApp.Run(async ctx =>
{
    var ex = ctx.Features.Get<IExceptionHandlerFeature>()?.Error;
    var (status, title) = ex switch
    {
        BusinessRuleException => (StatusCodes.Status400BadRequest, ex.Message),
        KeyNotFoundException => (StatusCodes.Status404NotFound, ex.Message),
        _ => (StatusCodes.Status500InternalServerError, "Something went wrong.")
    };
    ctx.Response.StatusCode = status;
    await ctx.Response.WriteAsJsonAsync(new { status, title }, (System.Text.Json.JsonSerializerOptions?)null, "application/problem+json");
}));

app.UseSwagger();
app.UseSwaggerUI();
app.UseCors();
app.MapControllers();
app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();

// Create the database and load demo data on first run.
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
    if (app.Configuration.GetValue("SeedDemoData", true))
        Seeder.Seed(db, Path.Combine(AppContext.BaseDirectory, "Data", "seed-data.json"));
}

app.Run();

public partial class Program;
