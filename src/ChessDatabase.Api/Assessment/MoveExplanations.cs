using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Engines;
using ChessDatabase.Rules;

namespace ChessDatabase.Api.Assessment;

/// <summary>
/// One sentence on why a move was an inaccuracy, mistake or blunder, read off the Engine's stored lines:
/// the line after the move (the refutation) and the best line before it. It says, first that applies:
/// the move allows mate; it misses a mate; it loses material; it misses winning material; otherwise which
/// move was better and by how much. Material is counted once the line has settled (no capture pending),
/// at most <see cref="MaxPlies"/> moves deep. Pure functions, no I/O.
/// </summary>
public static class MoveExplanations
{
    /// <summary>How far a line is followed to see what it wins.</summary>
    public const int MaxPlies = 10;

    private static readonly PieceType[] Counted = [PieceType.Pawn, PieceType.Knight, PieceType.Bishop, PieceType.Rook, PieceType.Queen];

    /// <param name="before">The position the move was played in.</param>
    /// <param name="best">The Engine's evaluation of <paramref name="before"/> (from the mover's side) and its best line.</param>
    /// <param name="after">The evaluation of the position after the move (from the other side) and the line that refutes it.</param>
    public static string? Explain(Position before, Move played, StoredEvaluation best, StoredEvaluation after)
    {
        var mover = before.SideToMove;
        var afterMove = before.Play(played);
        var (refutation, refutationSan) = afterMove.PlayableLine(after.Line);
        var (bestLine, bestSan) = before.PlayableLine(best.Line);
        var reply = refutationSan.Count > 0 ? Numbered(afterMove, refutationSan[0]) : null;
        var better = bestSan.Count > 0 ? Numbered(before, bestSan[0]) : null;

        if (after.Mate is > 0 and var mateAgainst && reply is not null)
            return mateAgainst == 1 ? $"Allows {reply}." : $"Allows mate in {mateAgainst}, starting with {reply}.";
        if (best.Mate is > 0 and var mateFor && better is not null)
            return mateFor == 1 ? $"Misses {better}." : $"Misses mate in {mateFor}, starting with {better}.";

        var start = Material.Of(before);
        var afterRefutation = Material.Of(Settle(afterMove, refutation));
        var lost = start.Balance(mover) - afterRefutation.Balance(mover);
        if (lost >= 1 && reply is not null)
            return $"Allows {reply}, losing {Describe(start, afterRefutation, mover, lost)}.";

        if (better is not null && bestLine.Count > 0 && bestLine[0] != played)
        {
            var afterBest = Material.Of(Settle(before, bestLine));
            var missed = afterBest.Balance(mover) - afterRefutation.Balance(mover);
            if (missed >= 1 && afterBest.Balance(mover) > start.Balance(mover))
                return $"Misses {better}, winning {Describe(start, afterBest, mover.Opposite(), afterBest.Balance(mover) - start.Balance(mover))}.";
        }

        if (better is null) return null;
        var bestScore = new EngineScore(best.Cp, best.Mate).ForWhite(mover);
        var afterScore = new EngineScore(after.Cp, after.Mate).ForWhite(mover.Opposite());
        return $"{better} was better: {Label(bestScore)} instead of {Label(afterScore)}.";
    }

    /// <summary>
    /// Plays <paramref name="line"/> from <paramref name="start"/> until no capture is pending: stops after a
    /// move when the next one is no capture (or there is none), at most <see cref="MaxPlies"/> moves.
    /// </summary>
    private static Position Settle(Position start, IReadOnlyList<Move> line)
    {
        var position = start;
        for (var i = 0; i < line.Count && i < MaxPlies; i++)
        {
            position = position.Play(line[i]);
            if (i + 1 >= line.Count || !IsCapture(position, line[i + 1])) break;
        }
        return position;
    }

    private static bool IsCapture(Position position, Move move) =>
        position[move.To] is not null
        || (position[move.From] is { Type: PieceType.Pawn } && move.From.File != move.To.File);

    /// <summary>"a pawn", "a knight", "the exchange", …: what <paramref name="side"/> gave up between the two counts.</summary>
    private static string Describe(Material from, Material to, Color side, double value)
    {
        int Net(PieceType type) => (from.Count(side, type) - to.Count(side, type)) - (from.Count(side.Opposite(), type) - to.Count(side.Opposite(), type));
        var minors = Net(PieceType.Knight) + Net(PieceType.Bishop);
        if (Net(PieceType.Queen) >= 1) return "the queen";
        if (Net(PieceType.Rook) >= 1 && minors <= -1) return "the exchange";
        if (Net(PieceType.Rook) >= 1) return "a rook";
        if (Net(PieceType.Knight) >= 1 && Net(PieceType.Bishop) <= 0) return "a knight";
        if (Net(PieceType.Bishop) >= 1 && Net(PieceType.Knight) <= 0) return "a bishop";
        if (minors >= 1) return "a piece";
        return Math.Round(value) switch
        {
            1 => "a pawn",
            2 => "two pawns",
            _ => "material",
        };
    }

    /// <summary>"4.Qxf7#" or "3...Nf6": a move with its number, for the position it is played in.</summary>
    private static string Numbered(Position position, string san) =>
        position.SideToMove == Color.White ? $"{position.FullmoveNumber}.{san}" : $"{position.FullmoveNumber}...{san}";

    /// <summary>"+0.35", "−1.20", "#3", "#−3": from White's side, as the app shows scores.</summary>
    private static string Label(EngineScore white)
    {
        if (white.Mate is { } mate) return mate >= 0 ? $"#{mate}" : $"#−{-mate}";
        var pawns = (white.Cp ?? 0) / 100.0;
        if (pawns == 0) return "0.00";
        return (pawns > 0 ? "+" : "−") + Math.Abs(pawns).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);
    }

    /// <summary>The pieces on the board, counted by side and type.</summary>
    private sealed class Material
    {
        private readonly Dictionary<(Color, PieceType), int> _counts = [];

        public static Material Of(Position position)
        {
            var material = new Material();
            for (var index = 0; index < 64; index++)
                if (position[new Square(index)] is { } piece)
                    material._counts[(piece.Color, piece.Type)] = material.Count(piece.Color, piece.Type) + 1;
            return material;
        }

        public int Count(Color side, PieceType type) => _counts.GetValueOrDefault((side, type));

        /// <summary>The side's material minus the other side's, in pawns (1, 3, 3, 5, 9).</summary>
        public double Balance(Color side) => Value(side) - Value(side.Opposite());

        private double Value(Color side) => Counted.Sum(type => Count(side, type) * type switch
        {
            PieceType.Pawn => 1,
            PieceType.Knight or PieceType.Bishop => 3,
            PieceType.Rook => 5,
            _ => 9,
        });
    }
}
