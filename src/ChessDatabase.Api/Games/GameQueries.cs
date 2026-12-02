using ChessDatabase.Api.Collection;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Games;

/// <summary>Reading Games from the Collection the way the API shows them.</summary>
public static class GameQueries
{
    /// <summary>Games with their Opponent, Event and Tags, and optionally the move tree.</summary>
    public static IQueryable<GameRecord> WithDetails(this IQueryable<GameRecord> games, bool withMoves = false)
    {
        IQueryable<GameRecord> query = games.AsNoTracking().Include(g => g.Opponent).Include(g => g.Event).Include(g => g.Tags);
        if (withMoves) query = query.Include(g => g.MoveNodes);
        return query.AsSplitQuery();
    }

    public static async Task<string> OwnerNameAsync(CollectionDbContext db)
    {
        var name = (await db.Settings.AsNoTracking().SingleOrDefaultAsync())?.OwnerName;
        return string.IsNullOrWhiteSpace(name) ? "Owner" : name;
    }

    public static async Task<GameDto?> LoadGameDtoAsync(CollectionDbContext db, int id)
    {
        var game = await db.Games.WithDetails(withMoves: true).SingleOrDefaultAsync(g => g.Id == id);
        if (game is null) return null;

        var summary = (await GameSummaries.LoadAsync(db, [id])).Of(game);
        var (firstMoves, nodes) = new MoveTree(game.MoveNodes).ToDtos();
        return new GameDto(summary, game, MoveTree.StartPosition.ToFen(), firstMoves, nodes);
    }
}
