using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;

namespace ChessDatabase.Api.Statistics;

/// <summary>A win against a higher-rated Opponent, by how many Elo points they were above the Owner.</summary>
public sealed record UpsetDto(GameSummaryDto Game, int EloGap);

/// <summary>The Owner's Accuracy in one Game.</summary>
public sealed record AccuracyHighlightDto(GameSummaryDto Game, double Accuracy);

/// <summary>Games in a row, oldest to newest; the dates are the first and last Game's.</summary>
public sealed record StreakDto(int Games, string From, string To);

/// <summary>
/// The Owner's standout Games and runs. Elo highlights only count Games where the Opponent's Elo is
/// recorded; on a tie the newest Game is shown. Each one is null when no Game qualifies.
/// </summary>
/// <param name="BestWin">The highest-rated Opponent the Owner beat.</param>
/// <param name="BestDraw">The highest-rated Opponent the Owner held to a draw.</param>
/// <param name="WorstLoss">The lowest-rated Opponent the Owner lost to.</param>
/// <param name="BiggestUpset">The win with the largest Elo gap in the Opponent's favour (both Elos recorded).</param>
/// <param name="BestAccuracy">The Owner's most accurate analysed Game.</param>
/// <param name="LongestWinningStreak">Most wins in a row, over dated Games in date order.</param>
/// <param name="LongestUnbeatenStreak">Most Games in a row without a loss, over dated Games in date order.</param>
public sealed record HighlightsDto(
    GameSummaryDto? BestWin, GameSummaryDto? BestDraw, GameSummaryDto? WorstLoss, UpsetDto? BiggestUpset,
    AccuracyHighlightDto? BestAccuracy, StreakDto? LongestWinningStreak, StreakDto? LongestUnbeatenStreak);

public static class Highlights
{
    /// <param name="ownerAccuracy">The Owner's Accuracy by Game id, for the analysed Games.</param>
    public static HighlightsDto Of(IReadOnlyList<(GameRecord Game, GameSummaryDto Row)> games, IReadOnlyDictionary<int, double> ownerAccuracy)
    {
        // Newest first, so that on a tie the first one found is the newest.
        var newest = games.OrderByDescending(g => g.Game.Date ?? "", StringComparer.Ordinal).ThenByDescending(g => g.Game.CreatedAt).ToList();
        var rated = newest.Where(g => g.Game.OpponentElo() is not null).ToList();

        GameSummaryDto? Extreme(OwnerResult result, bool highest)
        {
            var candidates = rated.Where(g => g.Game.ResultForOwner() == result).ToList();
            if (candidates.Count == 0) return null;
            var elo = highest ? candidates.Max(g => g.Game.OpponentElo()!.Value) : candidates.Min(g => g.Game.OpponentElo()!.Value);
            return candidates.First(g => g.Game.OpponentElo() == elo).Row;
        }

        var upset = rated
            .Where(g => g.Game.ResultForOwner() == OwnerResult.Win && g.Game.OwnerElo() is not null && g.Game.OpponentElo() > g.Game.OwnerElo())
            .Select(g => new UpsetDto(g.Row, g.Game.OpponentElo()!.Value - g.Game.OwnerElo()!.Value))
            .MaxBy(u => u.EloGap);

        var accuracy = newest
            .Where(g => ownerAccuracy.ContainsKey(g.Game.Id))
            .Select(g => new AccuracyHighlightDto(g.Row, Math.Round(ownerAccuracy[g.Game.Id], 1)))
            .MaxBy(a => a.Accuracy);

        var chronological = games.Where(g => g.Game.Date is not null)
            .OrderBy(g => g.Game.Date, StringComparer.Ordinal).ThenBy(g => g.Game.CreatedAt).Select(g => g.Game).ToList();

        return new HighlightsDto(
            Extreme(OwnerResult.Win, highest: true),
            Extreme(OwnerResult.Draw, highest: true),
            Extreme(OwnerResult.Loss, highest: false),
            upset,
            accuracy,
            LongestStreak(chronological, r => r == OwnerResult.Win),
            LongestStreak(chronological, r => r != OwnerResult.Loss));
    }

    /// <summary>The longest run of Games whose result keeps it going; the earliest such run on a tie. Null when there is none.</summary>
    private static StreakDto? LongestStreak(List<GameRecord> chronological, Func<OwnerResult, bool> keepsGoing)
    {
        (int Start, int Length) best = (0, 0);
        var start = 0;
        for (var i = 0; i <= chronological.Count; i++)
        {
            if (i < chronological.Count && keepsGoing(chronological[i].ResultForOwner())) continue;
            if (i - start > best.Length) best = (start, i - start);
            start = i + 1;
        }
        return best.Length == 0
            ? null
            : new StreakDto(best.Length, chronological[best.Start].Date!, chronological[best.Start + best.Length - 1].Date!);
    }
}
