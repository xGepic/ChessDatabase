using System.Collections.Concurrent;
using ChessDatabase.Api.Collection;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Analysis;

/// <summary>
/// How strongly a side played in one Game, as an Elo, estimated from its Accuracy.
/// <paramref name="Margin"/> is the typical error (one standard deviation of the fit), <paramref name="Sides"/>
/// how many rated, analysed sides the estimate is calibrated on.
/// </summary>
public sealed record GameRatingDto(int? White, int? Black, int Margin, int Sides);

/// <summary>
/// Game ratings: an Elo estimate for one Game's play, from its Accuracy. Published Accuracy-to-Elo formulas
/// are rough and depend on the games behind them (online or over the board, time control, engine), so the
/// estimate is calibrated on the Collection itself: every analysed Game gives two points, each side's
/// Accuracy against the Elo recorded for that side, and a straight line is fitted through them. Without
/// enough points, or when they show no sensible relation, there is no estimate. Accuracy per analysis is
/// worked out once and kept for the app's run.
/// </summary>
public sealed class GameRatings
{
    /// <summary>The fit needs this many rated, analysed sides, spread over at least <see cref="MinEloSpread"/> Elo (standard deviation).</summary>
    public const int MinSides = 20, MinEloSpread = 100;

    /// <summary>Estimates stay within this distance of the Elos the fit has seen.</summary>
    private const int Reach = 200;

    private readonly ConcurrentDictionary<int, (DateTime AnalysedAt, double? White, double? Black)> _accuracy = new();

    /// <summary>The Game ratings for one Game's Accuracies, or null without a usable calibration.</summary>
    public async Task<GameRatingDto?> ForAsync(CollectionDbContext db, double? whiteAccuracy, double? blackAccuracy)
    {
        if (await FitAsync(db) is not { } fit) return null;
        return new GameRatingDto(fit.Estimate(whiteAccuracy), fit.Estimate(blackAccuracy), RoundToTen(fit.Margin), fit.Sides);
    }

    /// <summary>The line through every rated, analysed side's (Accuracy, Elo), or null when there is none to trust.</summary>
    public async Task<Fit?> FitAsync(CollectionDbContext db)
    {
        var accuracies = await AccuraciesAsync(db);
        var elos = await db.Games.AsNoTracking().Select(g => new { g.Id, g.WhiteElo, g.BlackElo }).ToDictionaryAsync(g => g.Id);
        var points = new List<(double Accuracy, double Elo)>();
        foreach (var (gameId, accuracy) in accuracies)
        {
            if (!elos.TryGetValue(gameId, out var game)) continue;
            if (game.WhiteElo is > 0 and var white && accuracy.White is { } w) points.Add((w, white));
            if (game.BlackElo is > 0 and var black && accuracy.Black is { } b) points.Add((b, black));
        }
        return Fit.Of(points);
    }

    /// <summary>Each analysed Game's Accuracy for White and Black (null for a side without moves), by Game id.</summary>
    public async Task<IReadOnlyDictionary<int, (double? White, double? Black)>> AccuraciesAsync(CollectionDbContext db)
    {
        var assessments = await db.EngineAssessments.AsNoTracking().Select(a => new { a.Id, a.GameId, a.AnalysedAt }).ToListAsync();
        var missing = assessments.Where(a => !_accuracy.TryGetValue(a.Id, out var known) || known.AnalysedAt != a.AnalysedAt)
            .Select(a => a.Id).ToList();
        foreach (var record in await db.EngineAssessments.AsNoTracking().Where(a => missing.Contains(a.Id)).ToListAsync())
        {
            var assessment = EngineAssessment.Assess(record);
            _accuracy[record.Id] = (record.AnalysedAt, assessment.WhiteAccuracy, assessment.BlackAccuracy);
        }

        return assessments
            .Where(a => _accuracy.ContainsKey(a.Id))
            .ToDictionary(a => a.GameId, a => (_accuracy[a.Id].White, _accuracy[a.Id].Black));
    }

    private static int RoundToTen(double value) => (int)Math.Round(value / 10, MidpointRounding.AwayFromZero) * 10;

    /// <summary>A least-squares line Elo = <see cref="Intercept"/> + <see cref="Slope"/> × Accuracy.</summary>
    public sealed record Fit(double Intercept, double Slope, double Margin, int Sides, double MinElo, double MaxElo)
    {
        /// <summary>
        /// Null with fewer than <see cref="MinSides"/> points, Elos too close together to show a trend, or a line
        /// that does not rise (more accurate play must mean a higher estimate).
        /// </summary>
        public static Fit? Of(IReadOnlyList<(double Accuracy, double Elo)> points)
        {
            if (points.Count < MinSides) return null;
            var meanAccuracy = points.Average(p => p.Accuracy);
            var meanElo = points.Average(p => p.Elo);
            var accuracyVariance = points.Sum(p => (p.Accuracy - meanAccuracy) * (p.Accuracy - meanAccuracy));
            var eloSpread = Math.Sqrt(points.Sum(p => (p.Elo - meanElo) * (p.Elo - meanElo)) / points.Count);
            if (accuracyVariance == 0 || eloSpread < MinEloSpread) return null;
            var slope = points.Sum(p => (p.Accuracy - meanAccuracy) * (p.Elo - meanElo)) / accuracyVariance;
            if (slope <= 0) return null;
            var intercept = meanElo - slope * meanAccuracy;
            var residuals = points.Sum(p => Math.Pow(p.Elo - (intercept + slope * p.Accuracy), 2));
            var margin = Math.Sqrt(residuals / Math.Max(1, points.Count - 2));
            return new Fit(intercept, slope, margin, points.Count, points.Min(p => p.Elo), points.Max(p => p.Elo));
        }

        /// <summary>The estimate for an Accuracy, to the nearest 10 and kept near the Elos seen; null for none.</summary>
        public int? Estimate(double? accuracy) =>
            accuracy is { } a ? RoundToTen(Math.Clamp(Intercept + Slope * a, MinElo - Reach, MaxElo + Reach)) : null;
    }
}
