using ChessDatabase.Api.Collection;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Games;

/// <summary>
/// Reading Games' main lines. The moves are the source of truth; the position index
/// is the copy <see cref="GameMoves"/> derives from them for looking positions up. Each read takes
/// whichever a question needs: the index when counting is enough (cheap), the moves when it
/// needs their ids or SAN. Also owns the one rule for whether something worked out from a main
/// line, such as an Engine Assessment, still matches the Game.
/// </summary>
public static class MainLines
{
    /// <summary>How many moves (plies) each main line has, from the position index. Every Game asked for is in the answer; one that doesn't exist has 0.</summary>
    public static async Task<Dictionary<int, int>> PlyCountsAsync(
        CollectionDbContext db, IReadOnlyCollection<int> gameIds, CancellationToken cancellationToken = default)
    {
        var counts = await db.PositionIndex.AsNoTracking().Where(p => gameIds.Contains(p.GameId) && p.Uci != null)
            .GroupBy(p => p.GameId).Select(g => new { GameId = g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.GameId, g => g.Count, cancellationToken);
        return gameIds.Distinct().ToDictionary(id => id, id => counts.GetValueOrDefault(id));
    }

    /// <summary>The main-line moves themselves (with ids and SAN). Every Game asked for is in the answer; one that doesn't exist has no moves.</summary>
    public static async Task<Dictionary<int, IReadOnlyList<MoveNodeRecord>>> MovesAsync(
        CollectionDbContext db, IReadOnlyCollection<int> gameIds, CancellationToken cancellationToken = default)
    {
        var nodes = (await db.MoveNodes.AsNoTracking().Where(n => gameIds.Contains(n.GameId)).ToListAsync(cancellationToken))
            .ToLookup(n => n.GameId);
        return gameIds.Distinct().ToDictionary(id => id, id => new MoveTree(nodes[id]).MainLine());
    }

    /// <summary>
    /// How many moves from the start a Game's main line still plays as <paramref name="analysed"/>
    /// did: everything worked out from those moves holds for that many. An Engine Assessment matches
    /// the Game when it follows all of them and the Game has no more.
    /// </summary>
    public static int FollowedPlies(IReadOnlyList<string> current, IReadOnlyList<string> analysed)
    {
        var plies = 0;
        while (plies < current.Count && plies < analysed.Count && current[plies] == analysed[plies]) plies++;
        return plies;
    }
}
