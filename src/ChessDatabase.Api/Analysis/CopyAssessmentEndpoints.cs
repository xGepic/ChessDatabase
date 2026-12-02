using ChessDatabase.Api.Assessment;
using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;
using static ChessDatabase.Api.ApiResults;

namespace ChessDatabase.Api.Analysis;

/// <param name="Copied">1 when the move gained something (a symbol, a Variation or both), 0 when it was already in the Game.</param>
public sealed record CopyResultDto(int Copied, GameDto Game);

/// <summary>
/// The only route from Engine Assessment to Annotations (ADR 0003): on the Owner's request, a
/// classified move gets its symbol (?!, ?, ??, or ! for a great move) and, for a
/// move the Engine had something against, the Engine's line becomes a Variation beside it.
/// A move symbol the Owner already set is kept, comments are never touched, and a line already in
/// the Game is followed rather than added again.
/// </summary>
public static class CopyAssessmentEndpoints
{
    public static void MapCopyAssessmentEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/games/{id:int}/assessment/moves/{ply:int}/copy", async (int id, int ply, CollectionDbContext db, GameMoves gameMoves) =>
        {
            if (await EngineAssessment.LoadAsync(db, id) is not { } assessment) return Results.NotFound();
            if (assessment.Move(ply) is not { } move) return Results.NotFound();
            if (move.Classification is not { } classification) return Invalid("ply", "The Engine had nothing against that move.");
            if (move.NodeId is not { } nodeId) return Invalid("ply", "That move has changed since the analysis. Analyse the Game again.");

            var copied = await CopyAsync(gameMoves, id, nodeId, classification, move.BestLineUci);
            return Results.Ok(new CopyResultDto(copied ? 1 : 0, (await GameQueries.LoadGameDtoAsync(db, id))!));
        });
    }

    /// <summary>Copies the move's symbol and, unless it was great, the Engine's line; whether anything changed.</summary>
    private static async Task<bool> CopyAsync(
        GameMoves gameMoves, int gameId, int nodeId, MoveClassification classification, IReadOnlyList<string> bestLineUci)
    {
        await using var edit = (await gameMoves.OpenAsync(gameId))!;
        if (edit.Node(nodeId) is not { } node) return false; // changed meanwhile
        var changed = false;
        if (!node.Nags.Any(Nags.IsMoveSymbol))
        {
            node.Nags = [SymbolFor(classification), .. node.Nags];
            changed = true;
        }
        if (!IsGood(classification) && bestLineUci.Count > 0 && bestLineUci[0] != node.Uci)
            changed |= (await edit.AddLineAsync(node.ParentId, [.. bestLineUci])).Changed;
        await edit.SaveAsync();
        return changed;
    }

    private static int SymbolFor(MoveClassification classification) => classification switch
    {
        MoveClassification.Inaccuracy => Nags.Dubious,
        MoveClassification.Mistake => Nags.Mistake,
        MoveClassification.Blunder => Nags.Blunder,
        _ => Nags.Good,
    };

    private static bool IsGood(MoveClassification classification) => classification is MoveClassification.Great;
}
