using ChessDatabase.Api.Collection;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Statistics;

/// <summary>A row of the Players list.</summary>
/// <param name="LastDate">The date of the newest dated Game against them.</param>
/// <param name="Title">Their title in the newest Game that gives one (titles are recorded per Game), e.g. "IM".</param>
public sealed record PlayerRowDto(int Id, string Name, string? FideId, ScoreDto Score, string? LastDate, string? Title);

public static class PlayerListEndpoints
{
    /// <summary>Maps GET /api/players/overview?search=: the Players, most Games against them first, then by name.</summary>
    public static void MapPlayerListEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/players/overview", async (string? search, CollectionDbContext db) =>
        {
            var term = search?.Trim() ?? "";
            var players = (await db.Players.AsNoTracking().ToListAsync())
                .Where(p => term.Length == 0 || p.Name.Contains(term, StringComparison.CurrentCultureIgnoreCase))
                .ToList();
            var ids = players.Select(p => p.Id).ToList();
            var games = (await db.Games.AsNoTracking().Where(g => ids.Contains(g.OpponentId)).ToListAsync()).ToLookup(g => g.OpponentId);
            return players
                .OrderByDescending(p => games[p.Id].Count())
                .ThenBy(p => p.Name, StringComparer.CurrentCultureIgnoreCase)
                .Select(p => new PlayerRowDto(p.Id, p.Name, p.FideId, ScoreDto.Of(games[p.Id]),
                    games[p.Id].Select(g => g.Date).Where(d => d is not null).Max(StringComparer.Ordinal),
                    Figures.NewestFirst(games[p.Id]).Select(g => g.OpponentTitle).FirstOrDefault(t => t is not null)))
                .ToList();
        });
    }
}
