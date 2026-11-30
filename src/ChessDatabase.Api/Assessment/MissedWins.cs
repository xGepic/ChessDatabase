using ChessDatabase.Api.Engines;

namespace ChessDatabase.Api.Assessment;

/// <summary>
/// A Missed Win: the Opponent's mistake or blunder left the Owner clearly better, and the Owner's reply
/// gave much of it back without being a mistake itself. Winning chance hardly moves once a side is
/// well ahead (+9 and +4 are both nearly won), so these are measured in centipawns, capped at ±10 as
/// Lichess caps them. Pure functions, no I/O.
/// </summary>
public static class MissedWins
{
    /// <summary>The Owner was at least this far ahead after the Opponent's error, and gave back at least this much.</summary>
    public const int AheadFrom = 200, GivenBackFrom = 200;

    /// <summary>In training, an answer is right when it keeps the advantage to within this of the Engine's best.</summary>
    public const int RightWithin = 100;

    private const int Ceiling = 1000;

    /// <summary>A score in centipawns from the side to move, mates as ±10 pawns; "mate 0" (checkmated) as −10.</summary>
    public static int Cp(EngineScore score) => score.Mate switch
    {
        > 0 => Ceiling,
        { } => -Ceiling,
        null => Math.Clamp(score.Cp ?? 0, -Ceiling, Ceiling),
    };

    /// <summary>How much of the mover's advantage a move gave back: <paramref name="before"/> from the mover's side, <paramref name="after"/> from the other side's.</summary>
    public static int GivenBack(EngineScore before, EngineScore after) => Math.Max(0, Cp(before) + Cp(after));

    /// <summary>
    /// Whether a move is a Missed Win: the previous move (the other side's) was a mistake or blunder,
    /// this one isn't (it would be trained as one already) and isn't the Engine's, the mover was at least
    /// <see cref="AheadFrom"/> ahead, and the move gave back at least <see cref="GivenBackFrom"/>.
    /// </summary>
    public static bool Is(MoveClassification? previous, MoveClassification? classification, bool playedBest, EngineScore before, EngineScore after) =>
        previous is MoveClassification.Mistake or MoveClassification.Blunder
        && classification is not (MoveClassification.Mistake or MoveClassification.Blunder)
        && !playedBest
        && Cp(before) >= AheadFrom
        && GivenBack(before, after) >= GivenBackFrom;
}
