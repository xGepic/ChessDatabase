using ChessDatabase.Api.Assessment;
using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Engines;
using ChessDatabase.Api.Games;
using ChessDatabase.Api.Openings;
using ChessDatabase.Rules;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Analysis;

/// <summary>A position's evaluation from White's side; Mate 0 means the side to move is checkmated.</summary>
public sealed record AssessedPositionDto(int Ply, double WhitePercent, int? Cp, int? Mate);

/// <param name="NodeId">The move in the Game, or null if the main line has changed there since.</param>
/// <param name="Loss">Winning chance given away, in points (Lichess scale, −100…+100).</param>
/// <param name="BestSan">The Engine's move in the position before, and its line.</param>
/// <param name="Explanation">For an inaccuracy, mistake or blunder: one sentence on what went wrong (see <see cref="MoveExplanations"/>).</param>
public sealed record AssessedMoveDto(
    int Ply, int? NodeId, string San, MoveClassification? Classification, double Loss, double Accuracy,
    string? BestSan, IReadOnlyList<string> BestLineSan, IReadOnlyList<string> BestLineUci, string? Explanation = null);

/// <summary>
/// The rules behind the marks, for the Owner to read: where each Move Classification starts, in
/// percentage points of winning chance given away, and how many rated, analysed sides a Game Rating needs.
/// </summary>
public sealed record AssessmentRulesDto(double InaccuracyFrom, double MistakeFrom, double BlunderFrom, int GameRatingMinSides)
{
    public static readonly AssessmentRulesDto Current = new(
        Assessor.InaccuracyFrom / 2, Assessor.MistakeFrom / 2, Assessor.BlunderFrom / 2, GameRatings.MinSides);
}

/// <param name="Stale">The main line has changed since the analysis; moves after the change have no NodeId.</param>
/// <param name="GameRating">Each side's play as an Elo estimate (see <see cref="GameRatings"/>); null until the Collection can calibrate one.</param>
public sealed record EngineAssessmentDto(
    int GameId, string EngineName, int Threads, int HashMb, double SecondsPerMove, DateTimeOffset AnalysedAt, bool Stale,
    double? WhiteAccuracy, double? BlackAccuracy, IReadOnlyList<AssessedPositionDto> Positions, IReadOnlyList<AssessedMoveDto> Moves,
    GameRatingDto? GameRating, AssessmentRulesDto Rules);

/// <summary>A move of the analysed main line as Copy needs it.</summary>
/// <param name="NodeId">The move in the Game, or null if the main line has changed there since.</param>
/// <param name="BestLineUci">The Engine's line in the position before the move.</param>
public sealed record AssessedMove(int Ply, int? NodeId, MoveClassification? Classification, IReadOnlyList<string> BestLineUci);

/// <summary>
/// A Game's Engine Assessment (ADR 0003: kept apart from the Owner's Annotations): the Move
/// Classifications and Accuracy worked out from the stored evaluations, matched to the Game's
/// current main line. Moves after a change to the main line no longer have a move in the Game.
/// </summary>
public sealed class EngineAssessment
{
    private readonly EngineAssessmentRecord _record;
    private readonly IReadOnlyList<MoveNodeRecord> _current;
    private readonly int _followed;
    private readonly GameAssessment _assessment;
    private readonly Line _line;

    private EngineAssessment(EngineAssessmentRecord record, IReadOnlyList<MoveNodeRecord> current)
    {
        _record = record;
        _current = current;
        _followed = MainLines.FollowedPlies([.. current.Select(n => n.Uci)], record.MainLine);
        _assessment = Assess(record);
        _line = Line.FromUci(record.MainLine);
    }

    /// <summary>The Game's Engine Assessment, or null if it has none.</summary>
    public static async Task<EngineAssessment?> LoadAsync(CollectionDbContext db, int gameId)
    {
        var record = await db.EngineAssessments.AsNoTracking().SingleOrDefaultAsync(a => a.GameId == gameId);
        if (record is null) return null;
        return new EngineAssessment(record, (await MainLines.MovesAsync(db, [gameId]))[gameId]);
    }

    /// <summary>Move Classifications and Accuracy worked out from the stored evaluations. Book moves are never classified.</summary>
    public static GameAssessment Assess(EngineAssessmentRecord record) =>
        Assessor.Assess(
            [.. record.Positions.Select(p => new PositionEvaluation(
                new EngineScore(p.Cp, p.Mate), p.Line, p.Second is { } s ? new EngineScore(s.Cp, s.Mate) : null))], record.MainLine,
            OpeningClassifier.BookMoves(Line.FromUci(record.MainLine).Positions.Skip(1)));

    /// <summary>The main line has changed since the analysis.</summary>
    public bool Stale => _followed != _record.MainLine.Count || _current.Count != _record.MainLine.Count;

    /// <summary>Each side's Accuracy as shown (one decimal), or null for a side without moves.</summary>
    public double? WhiteAccuracy => RoundOrNull(_assessment.WhiteAccuracy);

    public double? BlackAccuracy => RoundOrNull(_assessment.BlackAccuracy);

    /// <summary>The analysed move at a ply (1 = White's first move), or null past the analysed main line.</summary>
    public AssessedMove? Move(int ply)
    {
        if (ply < 1 || ply > _record.MainLine.Count) return null;
        var (bestMoves, _) = _line.Positions[ply - 1].PlayableLine(_record.Positions[ply - 1].Line);
        return new AssessedMove(ply, NodeAt(ply), _assessment.Moves[ply - 1].Classification, [.. bestMoves.Select(b => b.ToUci())]);
    }

    private int? NodeAt(int ply) => ply <= _followed ? _current[ply - 1].Id : null;

    /// <summary>The Engine Assessment the way the API shows it.</summary>
    public EngineAssessmentDto ToDto(GameRatingDto? gameRating)
    {
        var positions = new List<AssessedPositionDto>();
        var moves = new List<AssessedMoveDto>();
        for (var ply = 0; ply < _record.Positions.Count; ply++)
        {
            var position = _line.Positions[ply];
            var stored = _record.Positions[ply];
            var white = new EngineScore(stored.Cp, stored.Mate).ForWhite(position.SideToMove);
            positions.Add(new AssessedPositionDto(ply, Round(_assessment.WhitePercents[ply]), white.Cp, white.Mate == 0 ? 0 : white.Mate));
            if (ply == _record.MainLine.Count) break;

            var (bestMoves, bestSan) = position.PlayableLine(stored.Line);
            var move = _assessment.Moves[ply];
            var explanation = move.Classification is MoveClassification.Inaccuracy or MoveClassification.Mistake or MoveClassification.Blunder
                ? MoveExplanations.Explain(position, _line.Moves[ply], stored, _record.Positions[ply + 1])
                : null;
            moves.Add(new AssessedMoveDto(
                ply + 1, NodeAt(ply + 1), _line.San[ply], move.Classification,
                Round(move.Loss), Round(move.Accuracy), bestSan is [var best, ..] ? best : null, bestSan, [.. bestMoves.Select(b => b.ToUci())],
                explanation));
        }

        return new EngineAssessmentDto(
            _record.GameId, _record.EngineName, _record.Threads, _record.HashMb, AnalysisTime.ToSeconds(_record.MsPerMove),
            new DateTimeOffset(DateTime.SpecifyKind(_record.AnalysedAt, DateTimeKind.Utc)), Stale,
            WhiteAccuracy, BlackAccuracy, positions, moves, gameRating, AssessmentRulesDto.Current);
    }

    private static double Round(double value) => Math.Round(value, 1);

    private static double? RoundOrNull(double? value) => value is { } v ? Round(v) : null;
}
