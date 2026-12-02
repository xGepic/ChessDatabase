using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Players;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Games;

/// <summary>
/// Game summaries (the rows of every list of Games) for a set of Games. Loading one reads what a
/// row needs besides the Game itself: the Owner's name and which Games have an Engine Assessment.
/// The Games must be read <see cref="GameQueries.WithDetails"/>.
/// </summary>
public sealed class GameSummaries
{
    private readonly string _ownerName;
    private readonly HashSet<int> _analysed;

    private GameSummaries(string ownerName, HashSet<int> analysed)
    {
        _ownerName = ownerName;
        _analysed = analysed;
    }

    /// <summary>Summaries for these Games.</summary>
    public static async Task<GameSummaries> LoadAsync(CollectionDbContext db, IEnumerable<int> gameIds)
    {
        var ids = gameIds.ToList();
        var analysed = await db.EngineAssessments.Where(a => ids.Contains(a.GameId)).Select(a => a.GameId).ToListAsync();
        return new GameSummaries(await GameQueries.OwnerNameAsync(db), [.. analysed]);
    }

    /// <summary>Summaries for any Game of the Collection.</summary>
    public static async Task<GameSummaries> LoadAllAsync(CollectionDbContext db)
    {
        var analysed = await db.EngineAssessments.Select(a => a.GameId).ToListAsync();
        return new GameSummaries(await GameQueries.OwnerNameAsync(db), [.. analysed]);
    }

    /// <summary>Whether the Game has an Engine Assessment.</summary>
    public bool IsAnalysed(int gameId) => _analysed.Contains(gameId);

    public GameSummaryDto Of(GameRecord game)
    {
        var opponent = new PlayerDto(game.Opponent.Id, game.Opponent.Name);
        var (white, black) = PlayerSides.ToWhiteAndBlack(game.OwnerColour, _ownerName, opponent.Name);
        var gameEvent = game.Event is null ? null : new EventDto(game.Event.Id, game.Event.Name);
        return new GameSummaryDto(game.Id, game.Date, game.OwnerColour, opponent, white, black,
            game.WhiteElo, game.BlackElo, game.OpponentElo(), game.Result.ToPgn(), gameEvent, game.Eco, game.OpeningName,
            IsAnalysed(game.Id), game.Round, game.OpponentTitle);
    }
}
