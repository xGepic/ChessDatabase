using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;

namespace ChessDatabase.Api.Statistics;

/// <summary>The Owner's score with one opening (ECO) and colour, and those Games, newest first.</summary>
public sealed record OwnerOpeningScoreDto(string? Eco, string? Name, OwnerColour OwnerColour, ScoreDto Score, IReadOnlyList<GameSummaryDto> Games);

/// <summary>The Owner's statistics ("My statistics"), over the Games the filters keep.</summary>
/// <param name="Openings">By ECO and the Owner's colour, most played first.</param>
/// <param name="AverageOpponentElo">Over rated Opponents only; null when there are none.</param>
/// <param name="RatedOpponentGames">How many Games the average is over.</param>
/// <param name="Highlights">Best win, best draw, worst loss, and the shortest and longest Game.</param>
public sealed record OwnerStatisticsDto(
    ScoreDto Score, ScoreDto White, ScoreDto Black, IReadOnlyList<OwnerOpeningScoreDto> Openings,
    double? AverageOpponentElo, int RatedOpponentGames, HighlightsDto Highlights);

public static class OwnerStatisticsEndpoints
{
    /// <summary>
    /// Maps GET /api/statistics/owner?from=&amp;to=. The date range means exactly what it means in the
    /// game list (partial dates overlap).
    /// </summary>
    public static void MapOwnerStatisticsEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/statistics/owner", async (string? from, string? to, CollectionDbContext db) =>
        {
            var query = new GameListQuery(From: GameValues.OptionalText(from), To: GameValues.OptionalText(to));
            if (query.Validate() is { Count: > 0 } errors) return Results.ValidationProblem(errors);
            var rows = await query.RunAsync(db);
            var games = rows.Select(r => r.Game).ToList();
            var rowById = rows.ToDictionary(r => r.Game.Id, r => r.Row);
            var plies = (await MainLines.IndexedAsync(db, rowById.Keys)).ToDictionary(l => l.Key, l => l.Value.Uci.Count);

            var rowsByOpening = rows.ToLookup(r => (r.Game.Eco, r.Game.OwnerColour));
            var openings = Figures.ByOpening(games, g => (g.Eco, g.OwnerColour),
                (key, name, score) => new OwnerOpeningScoreDto(key.Eco, name, key.OwnerColour, score,
                    [.. Figures.NewestFirst(rowsByOpening[key].Select(r => r.Game)).Select(g => rowById[g.Id])]));
            var opponentElos = games.Select(g => g.OpponentElo()).OfType<int>().ToList();

            return Results.Ok(new OwnerStatisticsDto(
                ScoreDto.Of(games),
                ScoreDto.Of(games.Where(g => g.OwnerColour == OwnerColour.White)),
                ScoreDto.Of(games.Where(g => g.OwnerColour == OwnerColour.Black)),
                openings,
                opponentElos.Count > 0 ? Math.Round(opponentElos.Average(), 1) : null,
                opponentElos.Count,
                Highlights.Of(rows, plies)));
        });
    }
}
