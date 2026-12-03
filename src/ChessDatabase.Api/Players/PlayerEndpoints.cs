using ChessDatabase.Api.Collection;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Players;

public sealed record PlayerDto(int Id, string Name);

public static class PlayerEndpoints
{
    public static void MapPlayerEndpoints(this IEndpointRouteBuilder app)
    {
        var players = app.MapGroup("/api/players");

        // Autocomplete. The Collection holds a few hundred Players at most, so matching in memory
        // keeps case-insensitive search correct for names with umlauts, which SQLite's LIKE is not.
        players.MapGet("/", async (string? search, CollectionDbContext db) =>
        {
            var all = await db.Players.AsNoTracking().ToListAsync();
            var term = search?.Trim() ?? "";
            return all
                .Where(p => term.Length == 0 || p.Name.Contains(term, StringComparison.CurrentCultureIgnoreCase))
                .OrderBy(p => p.Name, StringComparer.CurrentCultureIgnoreCase)
                .Select(p => new PlayerDto(p.Id, p.Name))
                .ToList();
        });
    }
}
