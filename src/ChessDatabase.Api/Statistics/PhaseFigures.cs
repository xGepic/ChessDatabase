using ChessDatabase.Api.Assessment;
using ChessDatabase.Api.Collection;
using ChessDatabase.Rules;

namespace ChessDatabase.Api.Statistics;

/// <summary>Gathers the Owner's moves of analysed Games by phase: how many, their Accuracy and the classified ones.</summary>
public sealed class PhaseFigures
{
    private readonly Dictionary<GamePhase, (List<(double Accuracy, double Weight)> Moves, int Inaccuracies, int Mistakes, int Blunders)> _byPhase =
        Enum.GetValues<GamePhase>().ToDictionary(p => p, _ => (new List<(double, double)>(), 0, 0, 0));

    /// <summary>Adds the Owner's moves of one analysed Game (its analysed main line).</summary>
    public void Add(EngineAssessmentRecord record, GameAssessment assessment, bool ownerWhite)
    {
        var phases = GamePhases.Of(Line.FromUci(record.MainLine));
        var weighted = Accuracy.Weighted(assessment.WhitePercents);
        for (var i = 0; i < phases.Count; i++)
        {
            if (WinningChances.WhiteMoved(i) != ownerWhite) continue;
            var figures = _byPhase[phases[i]];
            figures.Moves.Add(weighted[i]);
            switch (assessment.Moves[i].Classification)
            {
                case MoveClassification.Inaccuracy: figures.Inaccuracies++; break;
                case MoveClassification.Mistake: figures.Mistakes++; break;
                case MoveClassification.Blunder: figures.Blunders++; break;
            }
            _byPhase[phases[i]] = figures;
        }
    }

    public List<PhaseFiguresDto> ToList() =>
    [
        .. _byPhase.OrderBy(p => p.Key).Select(p => new PhaseFiguresDto(
            p.Key, p.Value.Moves.Count, Accuracy.Combine(p.Value.Moves) is { } a ? Math.Round(a, 1) : null,
            p.Value.Inaccuracies, p.Value.Mistakes, p.Value.Blunders)),
    ];
}
