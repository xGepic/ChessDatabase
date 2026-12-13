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

/// <summary>The Owner's statistics worked out from loaded Games: no database, so every figure can be tested directly.</summary>
public static class OwnerStatistics
{
    /// <param name="games">The Games with their list rows.</param>
    /// <param name="plies">The number of half-moves in each Game's main line, by Game id.</param>
    /// <param name="accuracies">White's and Black's Accuracy in each analysed Game, by Game id.</param>
    public static OwnerStatisticsDto Of(
        IReadOnlyList<(GameRecord Game, GameSummaryDto Row)> games, IReadOnlyDictionary<int, int> plies,
        IReadOnlyDictionary<int, (double? White, double? Black)> accuracies)
    {
        var records = games.Select(r => r.Game).ToList();
        var rowById = games.ToDictionary(r => r.Game.Id, r => r.Row);
        var gamesByOpening = records.ToLookup(g => (g.Eco, g.OwnerColour));
        var openings = Figures.ByOpening(records, g => (g.Eco, g.OwnerColour),
            (key, name, score) => new OwnerOpeningScoreDto(key.Eco, name, key.OwnerColour, score,
                [.. Figures.NewestFirst(gamesByOpening[key]).Select(g => rowById[g.Id])]));
        var rated = RatedOpponents.Of(records);

        return new OwnerStatisticsDto(
            ScoreDto.Of(records),
            ScoreDto.Of(records.Where(g => g.OwnerColour == OwnerColour.White)),
            ScoreDto.Of(records.Where(g => g.OwnerColour == OwnerColour.Black)),
            openings,
            rated.AverageElo,
            rated.Games,
            Performance.Of(records),
            AccuracyOf(records, accuracies),
            Highlights.Of(games, plies));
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
            var plies = await MainLines.PlyCountsAsync(db, [.. rows.Select(r => r.Game.Id)]);
            return Results.Ok(OwnerStatistics.Of(rows, plies, await ratings.AccuraciesAsync(db)));
        });
    }
}
