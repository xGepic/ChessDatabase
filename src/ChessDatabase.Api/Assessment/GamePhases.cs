using ChessDatabase.Rules;

namespace ChessDatabase.Api.Assessment;

public enum GamePhase
{
    Opening,
    Middlegame,
    Endgame,
}

/// <summary>
/// Divides a Game into opening, middlegame and endgame by what is left on the board, as Lichess does
/// (without its "mixedness" measure): the middlegame starts once at most 10 pieces other than pawns and
/// kings are left or either side has fewer than 4 pieces left on its back rank; the endgame once at
/// most 6 are left. Pure functions, no I/O.
/// </summary>
public static class GamePhases
{
    public const int MiddlegameFrom = 10, EndgameFrom = 6;

    /// <summary>The phase each move of <paramref name="line"/> was played in (the phase of the position before it).</summary>
    public static List<GamePhase> Of(Line line)
    {
        var phases = new List<GamePhase>(line.Count);
        var phase = GamePhase.Opening;
        for (var i = 0; i < line.Count; i++)
        {
            phase = Max(phase, Of(line.Positions[i]));
            phases.Add(phase);
        }
        return phases;
    }

    /// <summary>The phase a position alone belongs to.</summary>
    public static GamePhase Of(Position position)
    {
        int piecesLeft = 0, whiteBackRank = 0, blackBackRank = 0;
        for (var index = 0; index < 64; index++)
        {
            if (position[new Square(index)] is not { } piece) continue;
            if (piece.Type is not (PieceType.Pawn or PieceType.King)) piecesLeft++;
            var rank = index >> 3;
            if (piece.Color == Color.White && rank == 0) whiteBackRank++;
            if (piece.Color == Color.Black && rank == 7) blackBackRank++;
        }
        if (piecesLeft <= EndgameFrom) return GamePhase.Endgame;
        if (piecesLeft <= MiddlegameFrom || whiteBackRank < 4 || blackBackRank < 4) return GamePhase.Middlegame;
        return GamePhase.Opening;
    }

    /// <summary>A Game never goes back to an earlier phase.</summary>
    private static GamePhase Max(GamePhase a, GamePhase b) => a > b ? a : b;
}
