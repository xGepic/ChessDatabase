using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Pgn;
using static ChessDatabase.Api.ApiResults;

namespace ChessDatabase.Api.Games;

/// <summary>The HTTP side of changing a Game's moves; <see cref="GameMoves"/> does the work.</summary>
public static class MoveTreeEndpoints
{
    public static void MapMoveTreeEndpoints(this RouteGroupBuilder games)
    {
        games.MapPost("/{id:int}/moves", (int id, AddMoveRequest body, GameMoves moves, CollectionDbContext db) =>
            AddLineAsync(moves, db, id, body.ParentId, [body.Move], "move"));

        // A whole line at once, e.g. an Engine line the Owner clicked.
        games.MapPost("/{id:int}/moves/line", (int id, AddLineRequest body, GameMoves moves, CollectionDbContext db) =>
            AddLineAsync(moves, db, id, body.ParentId, body.Moves ?? [], "moves"));

        // The moves of a freshly entered Game from PGN instead of the board. Its tags are ignored:
        // the details were entered already.
        games.MapPost("/{id:int}/moves/pgn", (int id, LoadPgnRequest body, GameMoves moves, CollectionDbContext db) =>
            LoadPgnAsync(moves, db, id, body.Pgn));

        games.MapPost("/{id:int}/moves/{nodeId:int}/promote", (int id, int nodeId, GameMoves moves, CollectionDbContext db) =>
            ChangeAsync(moves, db, id, edit => edit.PromoteAsync(nodeId)));

        games.MapDelete("/{id:int}/moves/{nodeId:int}/variation", (int id, int nodeId, GameMoves moves, CollectionDbContext db) =>
            ChangeAsync(moves, db, id, edit => edit.DeleteVariationAsync(nodeId)));

        // Delete from here: the move and everything after it.
        games.MapDelete("/{id:int}/moves/{nodeId:int}", (int id, int nodeId, GameMoves moves, CollectionDbContext db) =>
            ChangeAsync(moves, db, id, edit => edit.DeleteFromAsync(nodeId)));
    }

    /// <summary>Plays a line from the parent; answers with its last move and the Game.</summary>
    private static async Task<IResult> AddLineAsync(
        GameMoves moves, CollectionDbContext db, int gameId, int? parentId, IReadOnlyList<string?> line, string field)
    {
        await using var edit = await moves.OpenAsync(gameId);
        if (edit is null) return Results.NotFound();
        var change = await edit.AddLineAsync(parentId, line);
        if (change.Problem is { } problem)
            return problem == MoveChangeProblem.NotInGame
                ? Invalid("parentId", "That move is not part of this Game.")
                : Invalid(field, Message(change));
        await edit.SaveAsync();
        return Results.Ok(new AddMoveResponse(change.Last!.Id, (await GameQueries.LoadGameDtoAsync(db, gameId))!));
    }

    private static async Task<IResult> LoadPgnAsync(GameMoves moves, CollectionDbContext db, int gameId, string? pgn)
    {
        await using var edit = await moves.OpenAsync(gameId);
        if (edit is null) return Results.NotFound();
        if (!edit.IsEmpty) return Invalid("pgn", "This Game already has moves. Delete them first to load PGN.");
        if (string.IsNullOrWhiteSpace(pgn)) return Invalid("pgn", "Paste the PGN of the Game.");

        var read = PgnReader.Read(pgn);
        if (read.Count == 0) return Invalid("pgn", "The PGN holds no Game.");
        if (read.Count > 1) return Invalid("pgn", $"The PGN holds {read.Count} Games. Load one Game at a time.");
        if (read[0].Entry is not { } entry) return Invalid("pgn", read[0].Error ?? "The PGN could not be read.");
        if (PgnMoveTree.CustomStartReason(entry) is { } reason) return Invalid("pgn", reason);
        if (PgnMoveTree.Build(entry.Moves, out var moveError) is not { } tree) return Invalid("pgn", moveError!);

        var change = await edit.LoadTreeAsync(tree.Nodes);
        if (change.Problem is not null) return Invalid("pgn", "The PGN has no moves.");
        await edit.SaveAsync();
        return Results.Ok(await GameQueries.LoadGameDtoAsync(db, gameId));
    }

    /// <summary>A change to one move of the Game; a move that isn't there is not found.</summary>
    private static async Task<IResult> ChangeAsync(
        GameMoves moves, CollectionDbContext db, int gameId, Func<GameMovesEdit, Task<MoveChange>> change)
    {
        await using var edit = await moves.OpenAsync(gameId);
        if (edit is null) return Results.NotFound();
        var result = await change(edit);
        if (result.Problem is { } problem)
            return problem == MoveChangeProblem.NotInGame ? Results.NotFound() : Invalid("nodeId", Message(result));
        await edit.SaveAsync();
        return Results.Ok(await GameQueries.LoadGameDtoAsync(db, gameId));
    }

    /// <summary>What the Owner is told when a change could not be made.</summary>
    private static string Message(MoveChange change) => change.Problem switch
    {
        MoveChangeProblem.NotInGame => "That move is not part of this Game.",
        MoveChangeProblem.NoMoves => "Give at least one move.",
        MoveChangeProblem.IllegalMove => $"'{change.IllegalMove}' is not a legal move here.",
        MoveChangeProblem.OnMainLine => "That move is on the main line, not in a Variation.",
        _ => throw new ArgumentOutOfRangeException(nameof(change)),
    };
}
