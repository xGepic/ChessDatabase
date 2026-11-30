using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;

namespace ChessDatabase.Api.Statistics;

/// <summary>
/// The Owner's performance rating over some Games, as FIDE works it out: the average rating of the
/// rated Opponents plus the difference FIDE's table gives for the score (FIDE Rating Regulations, table 8.1a),
/// +800 for a full score and −800 for none. Games against unrated Opponents are left out.
/// </summary>
public static class Performance
{
    /// <summary>The rating difference for a score of 50%, 51%, … 100% (index = percent − 50).</summary>
    private static readonly int[] Difference =
    [
        0, 7, 14, 21, 29, 36, 43, 50, 57, 65, 72, 80, 87, 95, 102, 110, 117, 125, 133, 141, 149, 158, 166, 175, 184,
        193, 202, 211, 220, 230, 240, 251, 262, 273, 284, 296, 309, 322, 336, 351, 366, 383, 401, 422, 444, 470, 501, 538, 589, 677, 800,
    ];

    /// <summary>The performance rating, or null when no Game is against a rated Opponent.</summary>
    public static int? Of(IEnumerable<GameRecord> games)
    {
        var rated = games.Where(g => g.OpponentElo() is not null).ToList();
        if (rated.Count == 0) return null;
        var average = Math.Round(rated.Average(g => g.OpponentElo()!.Value), MidpointRounding.AwayFromZero);
        var points = rated.Sum(g => g.ResultForOwner() switch { OwnerResult.Win => 1.0, OwnerResult.Draw => 0.5, _ => 0.0 });
        var percent = (int)Math.Round(100 * points / rated.Count, MidpointRounding.AwayFromZero);
        var difference = percent >= 50 ? Difference[percent - 50] : -Difference[50 - percent];
        return (int)average + difference;
    }
}
