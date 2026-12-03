using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;

namespace ChessDatabase.Api.Statistics;

/// <summary>The Owner's score with one opening (ECO) and colour, and those Games, newest first.</summary>
public sealed record OwnerOpeningScoreDto(string? Eco, string? Name, OwnerColour OwnerColour, ScoreDto Score, IReadOnlyList<GameSummaryDto> Games);

/// <summary>The Owner's statistics ("My statistics"), over the Games the filters keep.</summary>
/// <param name="Openings">By ECO and the Owner's colour, most played first.</param>
/// <param name="AverageOpponentElo">Over rated Opponents only; null when there are none.</param>
/// <param name="RatedOpponentGames">How many Games the average is over.</param>
/// <param name="Performance">The Owner's performance rating over all Games against rated Opponents (FIDE's method); null without any.</param>
/// <param name="Accuracy">The Owner's average Accuracy over the analysed Games.</param>
/// <param name="Highlights">Best win, best draw, worst loss, the shortest and longest Game, and the best tournament.</param>
public sealed record OwnerStatisticsDto(
    ScoreDto Score, ScoreDto White, ScoreDto Black, IReadOnlyList<OwnerOpeningScoreDto> Openings,
    double? AverageOpponentElo, int RatedOpponentGames, int? Performance, AccuracyDto Accuracy, HighlightsDto Highlights);

/// <summary>
/// The Owner's average Accuracy (the mean of each Game's), overall and by colour, over the Games with an
/// Engine Assessment; null where there are none. The counts say how many analysed Games each is over.
/// </summary>
public sealed record AccuracyDto(double? Overall, double? White, double? Black, int Games, int WhiteGames, int BlackGames);

public static class OwnerStatisticsEndpoints
{
    /// <summary>
    /// Maps GET /api/statistics/owner?from=&amp;to=. The date range means exactly what it means in the
    /// game list (partial dates overlap).
    /// </summary>
    public static void MapOwnerStatisticsEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/statistics/owner", async (string? from, string? to, CollectionDbContext db, Analysis.GameRatings ratings) =>
        {
            var query = new GameListQuery(From: GameValues.OptionalText(from), To: GameValues.OptionalText(to));
            if (query.Validate() is { Count: > 0 } errors) return Results.ValidationProblem(errors);
            var rows = await query.RunAsync(db);
            var games = rows.Select(r => r.Game).ToList();
            var rowById = rows.ToDictionary(r => r.Game.Id, r => r.Row);
            var plies = await MainLines.PlyCountsAsync(db, rowById.Keys);

            var rowsByOpening = rows.ToLookup(r => (r.Game.Eco, r.Game.OwnerColour));
            var openings = Figures.ByOpening(games, g => (g.Eco, g.OwnerColour),
                (key, name, score) => new OwnerOpeningScoreDto(key.Eco, name, key.OwnerColour, score,
                    [.. Figures.NewestFirst(rowsByOpening[key].Select(r => r.Game)).Select(g => rowById[g.Id])]));
            var opponentElos = games.Select(g => g.OpponentElo()).OfType<int>().ToList();
            var accuracies = await ratings.AccuraciesAsync(db);

            return Results.Ok(new OwnerStatisticsDto(
                ScoreDto.Of(games),
                ScoreDto.Of(games.Where(g => g.OwnerColour == OwnerColour.White)),
                ScoreDto.Of(games.Where(g => g.OwnerColour == OwnerColour.Black)),
                openings,
                opponentElos.Count > 0 ? Math.Round(opponentElos.Average(), 1) : null,
                opponentElos.Count,
                Performance.Of(games),
                AccuracyOf(games, accuracies),
                Highlights.Of(rows, plies)));
        });
    }

    private static AccuracyDto AccuracyOf(IEnumerable<GameRecord> games, IReadOnlyDictionary<int, (double? White, double? Black)> accuracies)
    {
        var mine = games
            .Select(g => (g.OwnerColour, Accuracy: accuracies.TryGetValue(g.Id, out var a) ? (g.OwnerColour == OwnerColour.White ? a.White : a.Black) : null))
            .Where(g => g.Accuracy is not null)
            .Select(g => (g.OwnerColour, Accuracy: g.Accuracy!.Value))
            .ToList();
        double? Mean(IEnumerable<double> values) => values.Any() ? Math.Round(values.Average(), 1) : null;
        var white = mine.Where(g => g.OwnerColour == OwnerColour.White).Select(g => g.Accuracy).ToList();
        var black = mine.Where(g => g.OwnerColour == OwnerColour.Black).Select(g => g.Accuracy).ToList();
        return new AccuracyDto(Mean(mine.Select(g => g.Accuracy)), Mean(white), Mean(black), mine.Count, white.Count, black.Count);
    }
}
