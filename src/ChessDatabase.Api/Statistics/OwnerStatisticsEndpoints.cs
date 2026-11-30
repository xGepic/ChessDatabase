using ChessDatabase.Api.Analysis;
using ChessDatabase.Api.Assessment;
using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Engines;
using ChessDatabase.Api.Games;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Statistics;

/// <summary>The Owner's score with one opening (ECO) and colour, and those Games, newest first.</summary>
public sealed record OwnerOpeningScoreDto(string? Eco, string? Name, OwnerColour OwnerColour, ScoreDto Score, IReadOnlyList<GameSummaryDto> Games);

/// <summary>The Owner's play in one phase of the analysed Games ("Where I lose points").</summary>
/// <param name="Moves">The Owner's moves in that phase, book moves included.</param>
/// <param name="Accuracy">Lichess's Accuracy over those moves; null without any.</param>
public sealed record PhaseFiguresDto(GamePhase Phase, int Moves, double? Accuracy, int Inaccuracies, int Mistakes, int Blunders);

/// <summary>The Owner's statistics ("My statistics"), over the Games the filters keep.</summary>
/// <param name="Openings">By ECO and the Owner's colour, most played first.</param>
/// <param name="RatingHistory">The Owner's Elo as recorded in each Game (unrated and undated Games left out).</param>
/// <param name="AverageOpponentElo">Over rated Opponents only; null when there are none.</param>
/// <param name="RatedOpponentGames">How many Games the average is over.</param>
/// <param name="Highlights">Best win, best draw, worst loss, biggest upset, best Accuracy and the longest streaks.</param>
/// <param name="Phases">Opening, middlegame and endgame, over the analysed Games (<paramref name="AnalysedGames"/>).</param>
public sealed record OwnerStatisticsDto(
    ScoreDto Score, ScoreDto White, ScoreDto Black, IReadOnlyList<OwnerOpeningScoreDto> Openings, IReadOnlyList<RatingPointDto> RatingHistory,
    double? AverageOpponentElo, int RatedOpponentGames, HighlightsDto Highlights, IReadOnlyList<PhaseFiguresDto> Phases, int AnalysedGames);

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
            var (accuracy, phases) = await OwnerAssessmentsAsync(db, games);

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
                Figures.RatingHistory(games, g => g.OwnerElo()),
                opponentElos.Count > 0 ? Math.Round(opponentElos.Average(), 1) : null,
                opponentElos.Count,
                Highlights.Of(rows, accuracy),
                phases,
                accuracy.Count));
        });
    }

    /// <summary>
    /// From the Engine Assessments of these Games: the Owner's Accuracy in each analysed Game, by Game id,
    /// and the Owner's figures per phase across them. Worked out from the stored evaluations.
    /// </summary>
    private static async Task<(Dictionary<int, double> Accuracy, List<PhaseFiguresDto> Phases)> OwnerAssessmentsAsync(
        CollectionDbContext db, List<GameRecord> games)
    {
        var byId = games.ToDictionary(g => g.Id);
        var ids = byId.Keys.ToList();
        var assessments = await db.EngineAssessments.AsNoTracking().Where(a => ids.Contains(a.GameId)).ToListAsync();
        var accuracy = new Dictionary<int, double>();
        var phases = new PhaseFigures();
        foreach (var record in assessments)
        {
            var assessment = AssessmentQueries.Assess(record);
            var ownerWhite = byId[record.GameId].OwnerColour == OwnerColour.White;
            if ((ownerWhite ? assessment.WhiteAccuracy : assessment.BlackAccuracy) is { } value) accuracy[record.GameId] = value;
            phases.Add(record, assessment, ownerWhite);
        }
        return (accuracy, phases.ToList());
    }
}
