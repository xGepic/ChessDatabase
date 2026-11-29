using System.Threading.Channels;
using ChessDatabase.Api.Assessment;
using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Engines;
using ChessDatabase.Api.Games;
using ChessDatabase.Api.Openings;
using ChessDatabase.Rules;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Analysis;

/// <summary>
/// Game Analysis of one Game: the Engine evaluates every position of the main line to a fixed depth,
/// capped by the time per position (MultiPV 1), and the result replaces the Game's Engine Assessment.
/// Where the Game's move was the Engine's and could be a Great Move, the Engine searches the position
/// once more without that move, for the score of the best other one.
/// The move tree is only read. Stockfish runs as several engines side by side, each taking the next
/// position (see <see cref="Workers"/>).
/// </summary>
public sealed class GameAnalyzer(EngineHost host, IServiceScopeFactory scopes, TimeProvider clock)
{
    /// <summary>
    /// The Engine stops each position at this depth, or at the time per position if that comes first.
    /// About the strength Lichess uses for its own Game analysis; with many threads it takes well under a second.
    /// </summary>
    public const int AnalysisDepth = 20;

    /// <summary>
    /// Threads per engine when Game Analysis splits Stockfish into several engines. At a fixed depth
    /// more threads in one engine mostly widen the search instead of finishing it sooner, while
    /// separate engines on separate positions add up: on a 104-position Game, 4 engines x 4 threads
    /// took 31 s where 1 engine x 16 threads took 90 s, reaching depth 20 as often.
    /// </summary>
    public const int ThreadsPerWorker = 4;

    /// <summary>Engine lines are stored up to this many moves.</summary>
    private const int StoredLineLength = 12;

    /// <summary>How much longer than the time per position the Engine may take before it counts as hung.</summary>
    private static readonly TimeSpan AnswerGrace = TimeSpan.FromSeconds(30);

    /// <param name="msPerMove">Overrides the Engine's Game Analysis time per position.</param>
    /// <param name="progress">Called with positions done so far and the total.</param>
    /// <exception cref="EngineException">The Engine could not be started, crashed or stopped answering.</exception>
    public async Task AnalyseAsync(int gameId, int? msPerMove, Func<int, int, Task> progress, CancellationToken cancellationToken)
    {
        EngineRecord definition;
        List<string> mainLine;
        using (var scope = scopes.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<CollectionDbContext>();
            definition = await db.StockfishAsync(cancellationToken);
            mainLine = [.. (await MainLines.MovesAsync(db, [gameId], cancellationToken))[gameId].Select(n => n.Uci)];
        }
        var time = msPerMove ?? definition.AnalysisMsPerMove;

        var total = mainLine.Count + 1;
        var line = Line.FromUci(mainLine);
        var book = OpeningClassifier.BookMoves(line.Positions.Skip(1));
        var positions = new StoredEvaluation[total];
        var engineName = definition.Name;
        var next = -1;
        var done = 0;
        using var reporting = new SemaphoreSlim(1, 1);
        // One engine failing stops the others; its error is the one that is thrown.
        using var failed = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        await progress(0, total);

        async Task WorkAsync(EngineRecord worker)
        {
            try
            {
                await using var engine = await StartEngineAsync(worker, failed.Token);
                engineName = engine.Name;
                for (var ply = Interlocked.Increment(ref next); ply < total; ply = Interlocked.Increment(ref next))
                {
                    var evaluation = await EvaluateAsync(engine, mainLine[..ply], line.Positions[ply], time, failed.Token);
                    if (ply < mainLine.Count && ply >= book && evaluation.Line is [var best, ..] && best == mainLine[ply]
                        && Assessor.CouldBeGreat(line, ply))
                    {
                        var others = line.Positions[ply].LegalMoves().Select(m => m.ToUci()).Where(m => m != best).ToList();
                        var second = await EvaluateAsync(engine, mainLine[..ply], line.Positions[ply], time, failed.Token, others);
                        evaluation = evaluation with { Second = new StoredScore(second.Cp, second.Mate) };
                    }
                    positions[ply] = evaluation;
                    var count = Interlocked.Increment(ref done);
                    await reporting.WaitAsync(failed.Token);
                    try { await progress(count, total); } finally { reporting.Release(); }
                }
            }
            catch when (!failed.IsCancellationRequested)
            {
                await failed.CancelAsync();
                throw;
            }
        }

        var workers = Workers(definition, total).Select(WorkAsync).ToList();
        try
        {
            await Task.WhenAll(workers);
        }
        catch
        {
            // Prefer the engine's own error over the cancellations it caused in the others.
            cancellationToken.ThrowIfCancellationRequested();
            throw workers.Select(w => w.Exception?.InnerException).FirstOrDefault(e => e is not OperationCanceledException and not null)
                ?? new EngineException("Game Analysis stopped.");
        }

        using (var scope = scopes.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<CollectionDbContext>();
            if (!await db.Games.AnyAsync(g => g.Id == gameId, cancellationToken)) return; // deleted meanwhile
            // One step: nobody ever sees the Game without an Engine Assessment in between.
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await db.EngineAssessments.Where(a => a.GameId == gameId).ExecuteDeleteAsync(cancellationToken);
            db.EngineAssessments.Add(new EngineAssessmentRecord
            {
                GameId = gameId,
                EngineName = engineName,
                Threads = definition.Threads,
                HashMb = definition.HashMb,
                MsPerMove = time,
                AnalysedAt = clock.GetUtcNow().UtcDateTime,
                MainLine = mainLine,
                Positions = [.. positions],
            });
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
    }

    /// <summary>
    /// Evaluates one position the way Game Analysis evaluates each position (MultiPV 1):
    /// <paramref name="position"/>, reached by <paramref name="moves"/> (UCI) from the start.
    /// </summary>
    /// <param name="msPerMove">The time to think: pass an Engine Assessment's own, to compare with its evaluations.</param>
    /// <exception cref="EngineException">The Engine could not be started, crashed or stopped answering.</exception>
    public async Task<StoredEvaluation> EvaluateOnceAsync(
        IReadOnlyList<string> moves, Position position, int msPerMove, CancellationToken cancellationToken = default)
    {
        EngineRecord definition;
        using (var scope = scopes.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<CollectionDbContext>();
            definition = await db.StockfishAsync(cancellationToken);
        }
        await using var engine = await StartEngineAsync(definition, cancellationToken);
        return await EvaluateAsync(engine, moves, position, msPerMove, cancellationToken);
    }

    /// <summary>
    /// The engines a Game Analysis runs: Stockfish with many threads becomes several engines of
    /// <see cref="ThreadsPerWorker"/> threads, sharing the Threads and Hash set for it, never more
    /// engines than positions.
    /// </summary>
    internal static IReadOnlyList<EngineRecord> Workers(EngineRecord definition, int positions)
    {
        var count = Math.Clamp(definition.Threads / ThreadsPerWorker, 1, Math.Max(1, positions));
        if (count == 1) return [definition];
        return [.. Enumerable.Range(0, count).Select(i => new EngineRecord
        {
            Id = definition.Id,
            Name = definition.Name,
            Path = definition.Path,
            Arguments = definition.Arguments,
            ReportedName = definition.ReportedName,
            MultiPv = 1,
            AnalysisMsPerMove = definition.AnalysisMsPerMove,
            // The threads and hash the Owner set are shared out, so the machine is loaded as before.
            Threads = definition.Threads / count + (i < definition.Threads % count ? 1 : 0),
            HashMb = Math.Max(16, definition.HashMb / count),
        })];
    }

    private async Task<UciEngine> StartEngineAsync(EngineRecord definition, CancellationToken cancellationToken)
    {
        var engine = await host.StartAsync(definition, multiPv: 1, cancellationToken);
        engine.Send("ucinewgame");
        return engine;
    }

    /// <param name="searchMoves">Only these moves are searched (UCI "searchmoves"); null searches all.</param>
    private static async Task<StoredEvaluation> EvaluateAsync(
        UciEngine engine, IReadOnlyList<string> moves, Position position, int msPerMove, CancellationToken cancellationToken,
        IReadOnlyList<string>? searchMoves = null)
    {
        // The rules settle positions without a legal move; the Engine isn't asked.
        if (position.LegalMoves().Count == 0)
            return position.IsCheck ? new StoredEvaluation(null, 0, []) : new StoredEvaluation(0, null, []);

        engine.SetPosition(moves);
        // Depth bounds the work in clear positions; the time per position is the cap for hard ones.
        engine.Send($"go depth {AnalysisDepth} movetime {msPerMove}" + (searchMoves is null ? "" : " searchmoves " + string.Join(' ', searchMoves)));

        UciInfo? best = null;
        string? bestmove = null;
        // Cancelling stops the search; the Engine then still answers with "bestmove", which is read.
        using var stop = cancellationToken.Register(() => { try { engine.Send("stop"); } catch (IOException) { } });
        using var answer = new CancellationTokenSource(TimeSpan.FromMilliseconds(msPerMove) + AnswerGrace);
        try
        {
            while (bestmove is null)
            {
                var line = await engine.ReadLineAsync(answer.Token);
                if (line.StartsWith("bestmove", StringComparison.Ordinal))
                    bestmove = line.Split(' ', StringSplitOptions.RemoveEmptyEntries).ElementAtOrDefault(1) ?? "";
                else if (UciInfo.TryParse(line, out var info) && info.MultiPv == 1)
                    best = info;
            }
        }
        catch (OperationCanceledException) when (answer.IsCancellationRequested)
        {
            throw new EngineException("The Engine stopped answering.");
        }
        catch (ChannelClosedException e)
        {
            throw new EngineException("The Engine stopped unexpectedly.", e);
        }
        cancellationToken.ThrowIfCancellationRequested();

        var engineLine = best?.Pv is { Count: > 0 } pv ? pv : [bestmove];
        var (legal, _) = position.PlayableLine(engineLine);
        var score = best?.Score ?? new EngineScore(0, null);
        return new StoredEvaluation(score.Cp, score.Mate, [.. legal.Take(StoredLineLength).Select(m => m.ToUci())]);
    }
}
