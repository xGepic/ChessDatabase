using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;

namespace ChessDatabase.Api.Statistics;

/// <summary>A Game and how many moves its main line has (a move is White's and Black's together: 1.e4 e5 is one).</summary>
public sealed record GameLengthDto(GameSummaryDto Game, int Moves);

/// <summary>
/// The Owner's standout Games. Elo highlights only count Games where the Opponent's Elo is recorded;
/// on a tie the newest Game is shown. Each one is null when no Game qualifies.
/// </summary>
/// <param name="BestWin">The highest-rated Opponent the Owner beat.</param>
/// <param name="BestDraw">The highest-rated Opponent the Owner held to a draw.</param>
/// <param name="WorstLoss">The lowest-rated Opponent the Owner lost to.</param>
/// <param name="ShortestGame">The Game with the fewest moves (Games without moves left out).</param>
/// <param name="LongestGame">The Game with the most moves.</param>
/// <param name="BestTournament">
/// The tournament with the Owner's highest performance rating, among those with at least
/// <see cref="Highlights.MinRatedGamesForTournament"/> Games against rated Opponents; on a tie the latest.
/// </param>
public sealed record HighlightsDto(
    GameSummaryDto? BestWin, GameSummaryDto? BestDraw, GameSummaryDto? WorstLoss, GameLengthDto? ShortestGame, GameLengthDto? LongestGame,
    TournamentRowDto? BestTournament);

public static class Highlights
{
    /// <summary>A tournament needs this many Games against rated Opponents to be the best one: one lucky win is not a tournament.</summary>
    public const int MinRatedGamesForTournament = 3;

    /// <param name="plies">The number of half-moves in each Game's main line, by Game id.</param>
    public static HighlightsDto Of(IReadOnlyList<(GameRecord Game, GameSummaryDto Row)> games, IReadOnlyDictionary<int, int> plies)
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

        var lengths = newest
            .Where(g => plies.GetValueOrDefault(g.Game.Id) > 0)
            .Select(g => new GameLengthDto(g.Row, (plies[g.Game.Id] + 1) / 2))
            .ToList();

        return new HighlightsDto(
            Extreme(OwnerResult.Win, highest: true),
            Extreme(OwnerResult.Draw, highest: true),
            Extreme(OwnerResult.Loss, highest: false),
            lengths.MinBy(l => l.Moves),
            lengths.MaxBy(l => l.Moves),
            BestTournament(games));
    }

    private static TournamentRowDto? BestTournament(IReadOnlyList<(GameRecord Game, GameSummaryDto Row)> games) => games
        .Where(g => g.Game.EventId is not null)
        .GroupBy(g => g.Game.EventId!.Value)
        .Where(group => group.Count(g => g.Game.OpponentElo() is not null) >= MinRatedGamesForTournament)
        .Select(group => TournamentEndpoints.Row(group.Key, group.First().Row.Event!.Name, [.. group.Select(g => g.Game)]))
        .OrderByDescending(t => t.Performance)
        .ThenByDescending(t => t.To ?? "", StringComparer.Ordinal)
        .FirstOrDefault();
}
