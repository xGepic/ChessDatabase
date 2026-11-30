using System.Threading.Channels;
using ChessDatabase.Api.Collection;
using ChessDatabase.Rules;
using Microsoft.EntityFrameworkCore;
using static ChessDatabase.Api.ApiResults;

namespace ChessDatabase.Api.Engines;

/// <param name="Moves">The moves (UCI) from the starting position (or <paramref name="Fen"/>) to the position where the Engine is to move.</param>
/// <param name="Elo">The strength to play at (Stockfish's UCI_Elo, <see cref="EngineOpponent.MinElo"/> to <see cref="EngineOpponent.MaxElo"/>); null plays at full strength.</param>
/// <param name="Fen">A set-up position the moves start from (Analysis Board); null is the starting position.</param>
public sealed record EngineMoveRequest(IReadOnlyList<string>? Moves, int? Elo, string? Fen = null);

/// <summary>The Engine's reply, in UCI and SAN.</summary>
public sealed record EngineMoveDto(string Uci, string San);

/// <summary>
/// Playing a position out against Stockfish: one move at a time, at full strength or held to an Elo
/// with Stockfish's own UCI_LimitStrength. Each move starts the Engine afresh with small settings
/// (a game needs no large hash), so it never gets in the way of Interactive Analysis or Game Analysis.
/// </summary>
public static class EngineOpponent
{
    /// <summary>Stockfish's range for UCI_Elo.</summary>
    public const int MinElo = 1320, MaxElo = 3190;

    /// <summary>The time the Engine takes per move.</summary>
    public const int MsPerMove = 1000;

    private const int Threads = 4, HashMb = 64;
    private static readonly TimeSpan AnswerGrace = TimeSpan.FromSeconds(10);

    /// <summary>Maps POST /api/engine/move: the Engine's move in a position.</summary>
    public static void MapEngineOpponentEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/engine/move", async (EngineMoveRequest body, CollectionDbContext db, EngineHost host, CancellationToken cancellationToken) =>
        {
            if (body.Elo is < MinElo or > MaxElo) return Invalid("elo", $"The strength runs from {MinElo} to {MaxElo} Elo.");
            if (StartPosition.Read(body.Fen, out var start) is { } problem) return Invalid("fen", problem);
            if (Line.Read(start, body.Moves ?? [], out _) is not { } line) return Invalid("moves", "Those moves are not a legal game.");
            IReadOnlyList<string> moves = [.. line.Moves.Select(m => m.ToUci())];
            var position = line.End;
            if (position.LegalMoves().Count == 0) return Invalid("moves", "The game is over: there is no move to play.");

            var stockfish = await db.StockfishAsync(cancellationToken);
            try
            {
                var uci = await MoveAsync(host, stockfish, moves, start, body.Elo, cancellationToken);
                if (!Move.TryParseUci(uci, out var move) || !position.IsLegal(move))
                    return Results.Problem("The Engine answered with an illegal move.", statusCode: StatusCodes.Status502BadGateway);
                return Results.Ok(new EngineMoveDto(uci, position.ToSan(move)));
            }
            catch (EngineException e)
            {
                return Results.Problem(e.Message, statusCode: StatusCodes.Status503ServiceUnavailable);
            }
        });
    }

    private static async Task<string> MoveAsync(
        EngineHost host, EngineRecord stockfish, IReadOnlyList<string> moves, Position start, int? elo, CancellationToken cancellationToken)
    {
        var settings = new EngineRecord
        {
            Id = stockfish.Id, Name = stockfish.Name, Path = stockfish.Path, Arguments = stockfish.Arguments,
            Threads = Math.Clamp(stockfish.Threads, 1, Threads), HashMb = Math.Min(stockfish.HashMb, HashMb),
        };
        await using var engine = await host.StartAsync(settings, multiPv: 1, cancellationToken);
        await engine.ConfigureAsync(elo is { } strength ? [("UCI_LimitStrength", "true"), ("UCI_Elo", strength)] : [("UCI_LimitStrength", "false")], cancellationToken);
        engine.Send("ucinewgame");
        engine.SetPosition(moves, start);
        engine.Send($"go movetime {MsPerMove}");

        using var answer = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        answer.CancelAfter(TimeSpan.FromMilliseconds(MsPerMove) + AnswerGrace);
        try
        {
            while (true)
            {
                var line = await engine.ReadLineAsync(answer.Token);
                if (line.StartsWith("bestmove", StringComparison.Ordinal))
                    return line.Split(' ', StringSplitOptions.RemoveEmptyEntries).ElementAtOrDefault(1) ?? "";
            }
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new EngineException("The Engine stopped answering.");
        }
        catch (ChannelClosedException e)
        {
            throw new EngineException("The Engine stopped unexpectedly.", e);
        }
    }
}
