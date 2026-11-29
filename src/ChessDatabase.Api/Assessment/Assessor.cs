using ChessDatabase.Api.Engines;
using ChessDatabase.Rules;

namespace ChessDatabase.Api.Assessment;

/// <summary>
/// The label Game Analysis gives a move: how much winning chance it gave away (inaccuracy, mistake,
/// blunder; see <see cref="Assessor.Classify"/>), or that it was an exceptionally good one (great, brilliant).
/// </summary>
public enum MoveClassification
{
    Inaccuracy,
    Mistake,
    Blunder,
    /// <summary>The only good move: the Engine's, and the best other move would have been a mistake.</summary>
    Great,
    /// <summary>A sound sacrifice: the Engine's move or as good, giving up material, in a position not already won.</summary>
    Brilliant,
}

/// <summary>The Engine's verdict on one position, as the Engine reports it: score from the side to move.</summary>
/// <param name="Line">The Engine's best line in UCI; its first move is the best move. Empty when no move is legal.</param>
/// <param name="Second">The score of the best other move, if the Engine was asked (see <see cref="Assessor.CouldBeGreat"/>).</param>
public sealed record PositionEvaluation(EngineScore Score, IReadOnlyList<string> Line, EngineScore? Second = null);

/// <param name="Loss">Winning chance the move gave away, in points on Lichess's scale (−100 to +100); never negative.</param>
/// <param name="Accuracy">How close the move was to the Engine's, 0–100.</param>
public sealed record AssessedMove(int Ply, double Loss, MoveClassification? Classification, double Accuracy);

/// <param name="WhitePercents">White's winning chance (0–100) in each position, from the start.</param>
/// <param name="WhiteAccuracy">Null when White made no move.</param>
public sealed record GameAssessment(
    IReadOnlyList<double> WhitePercents, IReadOnlyList<AssessedMove> Moves, double? WhiteAccuracy, double? BlackAccuracy);

/// <summary>
/// The Assessment module: turns the Engine's evaluations of a Game's positions into an Engine
/// Assessment (winning chance per position, Move Classification and Accuracy per move, Accuracy per
/// side). Lichess's formulas throughout. Pure functions, no I/O.
/// </summary>
public static class Assessor
{
    /// <summary>Thresholds in points of winning chance lost, on Lichess's −100…+100 scale (as Lichess classifies).</summary>
    public const double InaccuracyFrom = 10, MistakeFrom = 20, BlunderFrom = 30;

    /// <summary>A Great Move: the best other move would have lost at least this much winning chance (a mistake).</summary>
    public const double GreatFrom = MistakeFrom;

    /// <summary>A Brilliant Move loses at most this much winning chance: the Engine's move or practically as good.</summary>
    public const double BrilliantLossUpTo = 2;

    /// <summary>No Brilliant Move from this winning chance (percent) on: a sacrifice in a won position is no feat.</summary>
    public const double BrilliantBelow = 90;

    /// <summary>A Brilliant Move leaves the mover at least this winning chance (percent): a sacrifice that holds.</summary>
    public const double BrilliantAfterFrom = 40;

    /// <summary>A sacrifice gives up at least this much material, in pawns: a piece, or the exchange.</summary>
    public const int SacrificeFrom = 2;

    /// <summary>How many replies of the Engine line are followed to see whether material was given up.</summary>
    private const int SacrificeHorizon = 2;

    /// <summary>
    /// The winning chance a move gave away, in points on Lichess's −100…+100 scale: the mover's
    /// winning chance (0–100) before and after it. Never negative.
    /// </summary>
    public static double Loss(double moverPercentBefore, double moverPercentAfter) =>
        Math.Max(0, (moverPercentBefore - moverPercentAfter) * 2);

    public static MoveClassification? Classify(double loss) => loss switch
    {
        >= BlunderFrom => MoveClassification.Blunder,
        >= MistakeFrom => MoveClassification.Mistake,
        >= InaccuracyFrom => MoveClassification.Inaccuracy,
        _ => null,
    };

    /// <summary>
    /// Assesses the moves of a Game from the initial position: <paramref name="positions"/> has one
    /// evaluation per position, the starting one included, so one more than <paramref name="played"/>.
    /// A move that is the Engine's own choice is never an inaccuracy, mistake or blunder, and the first
    /// <paramref name="bookMoves"/> moves are never classified at all: known opening theory, where a
    /// short think's verdict is noise.
    /// </summary>
    public static GameAssessment Assess(IReadOnlyList<PositionEvaluation> positions, IReadOnlyList<string> played, int bookMoves = 0)
    {
        if (positions.Count != played.Count + 1)
            throw new ArgumentException("There must be one evaluation per position, including the starting one.");

        var line = Line.FromUci(played);
        var whitePercents = positions
            .Select((p, i) => WinningChances.WhitePercent(p.Score, WinningChances.WhiteMoved(i) ? Color.White : Color.Black))
            .ToList();

        var moves = new List<AssessedMove>(played.Count);
        for (var i = 0; i < played.Count; i++)
        {
            var whiteMoved = WinningChances.WhiteMoved(i);
            var before = whiteMoved ? whitePercents[i] : 100 - whitePercents[i];
            var after = whiteMoved ? whitePercents[i + 1] : 100 - whitePercents[i + 1];
            var loss = Loss(before, after);
            var playedBest = positions[i].Line is [var best, ..] && best == played[i];
            MoveClassification? classification = null;
            if (i >= bookMoves)
            {
                if (IsBrilliant(line, i, positions[i + 1], loss, before, after)) classification = MoveClassification.Brilliant;
                else if (playedBest && IsGreat(line, i, positions[i])) classification = MoveClassification.Great;
                else if (!playedBest) classification = Classify(loss);
            }
            moves.Add(new AssessedMove(i + 1, loss, classification, Accuracy.OfMove(before, after)));
        }

        var (white, black) = Accuracy.OfGame(whitePercents);
        return new GameAssessment(whitePercents, moves, white, black);
    }

    /// <summary>
    /// Whether the move at <paramref name="index"/> of <paramref name="line"/> can be a Great Move if
    /// it is the Engine's, and so whether Game Analysis asks the Engine for the best other move. Not a
    /// forced move (the only legal one), not a checkmate (nothing to find), and not a recapture of the
    /// piece that was just taken (obvious, even when nothing else holds).
    /// </summary>
    public static bool CouldBeGreat(Line line, int index)
    {
        var before = line.Positions[index];
        var move = line.Moves[index];
        if (before.LegalMoves().Count < 2 || line.Positions[index + 1].IsCheckmate) return false;
        if (index == 0) return true;
        var previous = line.Moves[index - 1];
        var recapture = previous.To == move.To && line.Positions[index - 1][previous.To] is not null && before[move.To] is not null;
        return !recapture;
    }

    /// <summary>The Engine's move, and the best other move would have lost at least <see cref="GreatFrom"/>.</summary>
    private static bool IsGreat(Line line, int index, PositionEvaluation before) =>
        before.Second is { } second && CouldBeGreat(line, index)
        && Loss(MoverPercent(before.Score), MoverPercent(second)) >= GreatFrom;

    /// <summary>
    /// The Engine's move or practically as good, in a position not already won and still holding
    /// afterwards, that gives up material: following the Engine's line from the position after the
    /// move, at some point where it is the mover's turn again, the mover is at least
    /// <see cref="SacrificeFrom"/> pawns down on before the move and doesn't win it straight back.
    /// </summary>
    private static bool IsBrilliant(Line line, int index, PositionEvaluation afterMove, double loss, double before, double after)
    {
        if (loss > BrilliantLossUpTo || before >= BrilliantBelow || after < BrilliantAfterFrom) return false;
        if (line.Positions[index].LegalMoves().Count < 2) return false;
        var mover = line.Positions[index].SideToMove;
        var start = Material(line.Positions[index], mover);

        var (reply, _) = line.Positions[index + 1].PlayableLine(afterMove.Line);
        var positions = new List<Position> { line.Positions[index + 1] };
        foreach (var move in reply.Take(SacrificeHorizon * 2)) positions.Add(positions[^1].Play(move));
        // positions[1], [3]: the mover's turn after each reply; the mover's next move may win the material straight back.
        for (var k = 1; k < positions.Count; k += 2)
        {
            var now = Material(positions[k], mover);
            var next = k + 1 < positions.Count ? Material(positions[k + 1], mover) : now;
            if (start - Math.Max(now, next) >= SacrificeFrom) return true;
        }
        return false;
    }

    /// <summary>The mover's material minus the other side's, in pawns (minor piece 3, rook 5, queen 9).</summary>
    private static int Material(Position position, Color mover)
    {
        var balance = 0;
        for (var i = 0; i < 64; i++)
        {
            if (position[new Square(i)] is not { } piece) continue;
            var value = piece.Type switch
            {
                PieceType.Pawn => 1,
                PieceType.Knight or PieceType.Bishop => 3,
                PieceType.Rook => 5,
                PieceType.Queen => 9,
                _ => 0,
            };
            balance += piece.Color == mover ? value : -value;
        }
        return balance;
    }

    /// <summary>The winning chance (percent) of the side to move, for a score from its side.</summary>
    private static double MoverPercent(EngineScore score) => WinningChances.WhitePercent(score, Color.White);
}
