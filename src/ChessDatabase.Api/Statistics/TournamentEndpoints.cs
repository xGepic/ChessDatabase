using System.Globalization;
using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Statistics;

/// <summary>One Event (tournament, league, match) with the Owner's figures in it.</summary>
/// <param name="From">The earliest Game date, possibly partial; null when no Game is dated.</param>
/// <param name="To">The latest Game date, possibly partial.</param>
/// <param name="AverageOpponentElo">Over rated Opponents only; null when there are none.</param>
/// <param name="Performance">The Owner's performance rating against rated Opponents (see <see cref="Statistics.Performance"/>); null without any.</param>
public sealed record TournamentRowDto(int Id, string Name, string? From, string? To, ScoreDto Score, double? AverageOpponentElo, int? Performance);

/// <param name="Games">In round order (rounds as numbers where they are), then by date.</param>
public sealed record TournamentDto(
    int Id, string Name, string? From, string? To, ScoreDto Score, double? AverageOpponentElo, int? Performance, IReadOnlyList<GameSummaryDto> Games);

/// <param name="GameIds">The Games to move.</param>
/// <param name="Event">The Event's name: an existing one (ignoring case) or a new one. Empty takes the Games out of any Event.</param>
public sealed record SetEventRequest(IReadOnlyList<int>? GameIds, string? Event);

/// <summary>Tournaments: the Owner's Events with their Games, and putting several Games into one Event at once.</summary>
public static class TournamentEndpoints
{
    public static void MapTournamentEndpoints(this IEndpointRouteBuilder app)
    {
        // Events with at least one Game, the latest first; undated ones last.
        app.MapGet("/api/tournaments", async (CollectionDbContext db) =>
        {
            var games = await db.Games.AsNoTracking().Include(g => g.Event).Where(g => g.EventId != null).ToListAsync();
            // By id: read without tracking, each Game carries its own copy of the Event.
            return games
                .GroupBy(g => g.EventId!.Value)
                .Select(group => Row(group.First().Event!, [.. group]))
                .OrderByDescending(r => r.To ?? "", StringComparer.Ordinal)
                .ThenBy(r => r.Name, StringComparer.CurrentCultureIgnoreCase)
                .ToList();
        });

        app.MapGet("/api/tournaments/{id:int}", async (int id, CollectionDbContext db) =>
        {
            var tournament = await db.Events.AsNoTracking().SingleOrDefaultAsync(e => e.Id == id);
            if (tournament is null) return Results.NotFound();
            var games = await db.Games.WithDetails().Where(g => g.EventId == id).ToListAsync();
            var ownerName = await GameQueries.OwnerNameAsync(db);
            var ids = games.Select(g => g.Id).ToList();
            var analysed = (await db.EngineAssessments.Where(a => ids.Contains(a.GameId)).Select(a => a.GameId).ToListAsync()).ToHashSet();
            var row = Row(tournament, games);
            return Results.Ok(new TournamentDto(
                row.Id, row.Name, row.From, row.To, row.Score, row.AverageOpponentElo, row.Performance,
                [.. InRoundOrder(games).Select(g => GameQueries.ToSummary(g, ownerName, analysed.Contains(g.Id)))]));
        });

        app.MapPut("/api/games/event", async (SetEventRequest body, CollectionDbContext db) =>
        {
            var ids = body.GameIds?.Distinct().ToList() ?? [];
            if (ids.Count == 0) return Results.ValidationProblem(new Dictionary<string, string[]> { ["gameIds"] = ["Choose at least one Game."] });
            if (body.Event?.Trim().Length > GameDetailLimits.Event)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["event"] = [$"At most {GameDetailLimits.Event} characters."] });
            // The Event is loaded too, so that taking a Game out of it (null) is a change EF sees.
            var games = await db.Games.Include(g => g.Event).Where(g => ids.Contains(g.Id)).ToListAsync();
            if (games.Count != ids.Count) return Results.NotFound();

            var tournament = await EventsAndTags.FindOrCreateEventAsync(db, body.Event);
            foreach (var game in games) game.Event = tournament;
            await db.SaveChangesAsync();
            return Results.Ok(new { Updated = games.Count, Event = tournament is null ? null : new EventDto(tournament.Id, tournament.Name) });
        });
    }

    private static TournamentRowDto Row(EventRecord tournament, List<GameRecord> games)
    {
        var dates = games.Select(g => g.Date).OfType<string>().ToList();
        var opponentElos = games.Select(g => g.OpponentElo()).OfType<int>().ToList();
        return new TournamentRowDto(
            tournament.Id, tournament.Name,
            dates.Count > 0 ? dates.Min(StringComparer.Ordinal) : null,
            dates.Count > 0 ? dates.Max(StringComparer.Ordinal) : null,
            ScoreDto.Of(games),
            opponentElos.Count > 0 ? Math.Round(opponentElos.Average(), 1) : null,
            Performance.Of(games));
    }

    /// <summary>Rounds that read as numbers ("3", "3.1") in number order, other rounds after them, then by date and entry.</summary>
    private static IEnumerable<GameRecord> InRoundOrder(List<GameRecord> games) => games
        .OrderBy(g => RoundNumber(g.Round) is null)
        .ThenBy(g => RoundNumber(g.Round) ?? 0)
        .ThenBy(g => g.Round ?? "", StringComparer.CurrentCultureIgnoreCase)
        .ThenBy(g => g.Date ?? "", StringComparer.Ordinal)
        .ThenBy(g => g.CreatedAt);

    private static double? RoundNumber(string? round) =>
        double.TryParse(round?.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var number) ? number : null;
}
