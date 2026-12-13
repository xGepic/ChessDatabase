using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;

namespace ChessDatabase.Api.Statistics;

/// <summary>The Owner's score over some Games: wins, draws and losses from the Owner's side.</summary>
/// <param name="Percent">Points (a draw counts half) per Game, in percent; 0 when there are no Games.</param>
/// <param name="WinPercent">Games won per Game, in percent (a draw is not a win); 0 when there are no Games.</param>
public sealed record ScoreDto(int Games, int Wins, int Draws, int Losses, double Percent, double WinPercent)
{
    /// <summary>Points: a win counts one, a draw half.</summary>
    public double Points => Wins + Draws / 2.0;

    public static ScoreDto Of(IEnumerable<GameRecord> games) => Of(games.Select(g => g.ResultForOwner()));

    public static ScoreDto Of(IEnumerable<OwnerResult> results)
    {
        int wins = 0, draws = 0, losses = 0;
        foreach (var result in results)
        {
            switch (result)
            {
                case OwnerResult.Win: wins++; break;
                case OwnerResult.Draw: draws++; break;
                default: losses++; break;
            }
        }
        var count = wins + draws + losses;
        double PercentOf(double part) => count == 0 ? 0 : Math.Round(part / count * 100, 1);
        return new ScoreDto(count, wins, draws, losses, PercentOf(wins + draws / 2.0), PercentOf(wins));
    }
}

/// <summary>The rated Opponents among some Games: their average Elo (null without any) and how many Games it is over.</summary>
public sealed record RatedOpponents(double? AverageElo, int Games)
{
    public static RatedOpponents Of(IEnumerable<GameRecord> games)
    {
        var elos = games.Select(g => g.OpponentElo()).OfType<int>().ToList();
        return new RatedOpponents(elos.Count > 0 ? Math.Round(elos.Average(), 1) : null, elos.Count);
    }
}

/// <summary>Figures shared by the Owner's statistics and the Players list.</summary>
public static class Figures
{
    /// <summary>
    /// The Owner's score per opening, grouped by <paramref name="key"/> (the ECO, perhaps with
    /// more), most played first, then by ECO; unclassified Games together under no ECO.
    /// <paramref name="row"/> makes a row from the key, the opening's name in those Games and the score.
    /// </summary>
    public static List<T> ByOpening<TKey, T>(IEnumerable<GameRecord> games, Func<GameRecord, TKey> key, Func<TKey, string?, ScoreDto, T> row) =>
        [.. games
            .GroupBy(key)
            .Select(g => (g.Key, g.First().Eco, Name: g.Select(x => x.OpeningName).FirstOrDefault(n => n is not null), Score: ScoreDto.Of(g)))
            .OrderByDescending(o => o.Score.Games).ThenBy(o => o.Eco ?? "~", StringComparer.Ordinal).ThenBy(o => o.Key)
            .Select(o => row(o.Key, o.Name, o.Score))];

    /// <summary>Newest first; Games without a date last.</summary>
    public static IOrderedEnumerable<GameRecord> NewestFirst(IEnumerable<GameRecord> games) => NewestFirst(games, g => g);

    /// <summary>Newest first by each item's Game; Games without a date last.</summary>
    public static IOrderedEnumerable<T> NewestFirst<T>(IEnumerable<T> items, Func<T, GameRecord> game) =>
        items.OrderByDescending(i => game(i).Date ?? "", StringComparer.Ordinal).ThenByDescending(i => game(i).CreatedAt);

    /// <summary>A tournament's row: its dates and the Owner's figures in its Games.</summary>
    public static TournamentRowDto Tournament(int id, string name, IReadOnlyList<GameRecord> games)
    {
        var dates = games.Select(g => g.Date).OfType<string>().ToList();
        return new TournamentRowDto(
            id, name,
            dates.Count > 0 ? dates.Min(StringComparer.Ordinal) : null,
            dates.Count > 0 ? dates.Max(StringComparer.Ordinal) : null,
            ScoreDto.Of(games),
            RatedOpponents.Of(games).AverageElo,
            Performance.Of(games));
    }
}
