using System.ComponentModel;
using System.Diagnostics;
using System.Threading.Channels;
using ChessDatabase.Rules;

namespace ChessDatabase.Api.Engines;

/// <summary>An Engine program that could not be started or did not speak UCI.</summary>
public sealed class EngineException(string message, Exception? inner = null) : Exception(message, inner);

/// <summary>
/// How far a search goes: to a depth, for a time, both (whichever comes first) or, with neither,
/// until it is stopped. <paramref name="SearchMoves"/> restricts it to those moves (UCI); null searches all.
/// </summary>
public sealed record SearchLimits(int? Depth = null, int? MoveTimeMs = null, IReadOnlyList<string>? SearchMoves = null)
{
    public static readonly SearchLimits UntilStopped = new();

    internal string GoCommand()
    {
        var go = "go";
        if (Depth is { } depth) go += $" depth {depth}";
        if (MoveTimeMs is { } ms) go += $" movetime {ms}";
        if (Depth is null && MoveTimeMs is null) go += " infinite";
        if (SearchMoves is { Count: > 0 } moves) go += " searchmoves " + string.Join(' ', moves);
        return go;
    }
}

/// <summary>The Engine's answer: its best move and its last report on its main line (MultiPV 1), if it sent one.</summary>
public sealed record SearchResult(string BestMove, UciInfo? Best);

/// <summary>
/// One running UCI engine process. Commands go to its standard input; its output lines are read
/// in order by one consumer at a time. Disposing sends "quit" and kills the process if it lingers.
/// </summary>
public sealed class UciEngine : IAsyncDisposable
{
    private static readonly TimeSpan HandshakeTimeout = TimeSpan.FromSeconds(10);

    /// <summary>How much longer than its time limit a search may take before the Engine counts as hung.</summary>
    private static readonly TimeSpan AnswerGrace = TimeSpan.FromSeconds(30);

    /// <summary>How long a stopped search may take to answer before the Engine counts as hung.</summary>
    private static readonly TimeSpan StopTimeout = TimeSpan.FromSeconds(10);
    private readonly Process _process;
    private readonly Channel<string> _output = Channel.CreateUnbounded<string>(new() { SingleWriter = true });
    private readonly Lock _inputLock = new();
    private int _disposed;

    private UciEngine(Process process)
    {
        _process = process;
        _ = Task.Run(PumpOutputAsync);
    }

    /// <summary>The name the Engine reports ("id name"), e.g. "Stockfish 17.1".</summary>
    public string Name { get; private set; } = "";

    public int ProcessId => _process.Id;

    /// <summary>The options the Engine announced in its handshake ("option name ..."). Others are never sent.</summary>
    private readonly HashSet<string> _announcedOptions = [with(StringComparer.OrdinalIgnoreCase)];

    /// <summary>Raised once when the engine is disposed.</summary>
    public event Action<UciEngine>? Disposed;

    /// <summary>Starts the program and completes the UCI handshake.</summary>
    public static async Task<UciEngine> StartAsync(string path, string? arguments, CancellationToken cancellationToken = default)
    {
        var start = new ProcessStartInfo(path, arguments ?? "")
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            WorkingDirectory = Path.GetDirectoryName(path) ?? "",
        };
        Process process;
        try
        {
            process = Process.Start(start) ?? throw new EngineException(NotAnEngine);
        }
        catch (Exception e) when (e is Win32Exception or InvalidOperationException)
        {
            throw new EngineException(NotAnEngine, e);
        }
        process.ErrorDataReceived += (_, _) => { };
        process.BeginErrorReadLine();

        var engine = new UciEngine(process);
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(HandshakeTimeout);
            engine.Send("uci");
            await engine.ReadUntilAsync(line =>
            {
                if (line.StartsWith("id name ", StringComparison.Ordinal)) engine.Name = line["id name ".Length..].Trim();
                else if (OptionName(line) is { } option) engine._announcedOptions.Add(option);
                return line == "uciok";
            }, timeout.Token);
            return engine;
        }
        catch (Exception e) when (e is OperationCanceledException or ChannelClosedException or IOException)
        {
            await engine.DisposeAsync();
            throw new EngineException(NotAnEngine, e);
        }
    }

    public const string NotAnEngine = "That program did not answer as a UCI engine.";

    /// <summary>The name in "option name {name} type ...", which may contain spaces.</summary>
    private static string? OptionName(string line)
    {
        const string prefix = "option name ";
        if (!line.StartsWith(prefix, StringComparison.Ordinal)) return null;
        var end = line.IndexOf(" type ", prefix.Length, StringComparison.Ordinal);
        return (end < 0 ? line[prefix.Length..] : line[prefix.Length..end]).Trim();
    }

    /// <summary>Tells the Engine the next search is from another game ("ucinewgame").</summary>
    public void NewGame() => Send("ucinewgame");

    private void Send(string command)
    {
        lock (_inputLock)
        {
            _process.StandardInput.WriteLine(command);
            _process.StandardInput.Flush();
        }
    }

    /// <summary>Sets up the position after these moves (UCI) from the starting position, or from <paramref name="start"/> when given.</summary>
    private void SetPosition(IReadOnlyList<string> moves, Position? start = null)
    {
        var from = start is null || start.ToFen() == Position.InitialFen ? "startpos" : $"fen {start.ToFen()}";
        Send(moves.Count == 0 ? $"position {from}" : $"position {from} moves {string.Join(' ', moves)}");
    }

    /// <summary>
    /// Sets the options the Engine announced (others are skipped), then
    /// waits until it is ready. A large hash or a neural network can take a while to load.
    /// </summary>
    /// <exception cref="EngineException">The Engine quit or did not get ready within a minute.</exception>
    public async Task ConfigureAsync(IEnumerable<(string Name, object Value)> options, CancellationToken cancellationToken = default)
    {
        try
        {
            foreach (var (name, value) in options)
                if (_announcedOptions.Contains(name)) Send($"setoption name {name} value {value}");
            Send("isready");
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromMinutes(1));
            await ReadUntilAsync(line => line == "readyok", timeout.Token);
        }
        catch (Exception e) when (e is ChannelClosedException or IOException)
        {
            throw new EngineException("stopped while loading its options", e);
        }
        catch (OperationCanceledException e) when (!cancellationToken.IsCancellationRequested)
        {
            throw new EngineException("did not get ready within a minute", e);
        }
    }

    /// <summary>
    /// Searches the position after <paramref name="moves"/> (from the starting position, or from
    /// <paramref name="start"/>) and returns the Engine's best move. Each report ("info" with a score)
    /// goes to <paramref name="onInfo"/> as it arrives. Cancelling stops the search: the Engine still
    /// answers with its best move so far, which is returned, not thrown. One search at a time: the
    /// Engine's output has one reader.
    /// </summary>
    /// <exception cref="EngineException">
    /// The Engine quit, or did not answer in time: 30 s past the search's time limit, or 10 s after being stopped.
    /// </exception>
    public async Task<SearchResult> SearchAsync(
        IReadOnlyList<string> moves, Position? start, SearchLimits limits,
        Func<UciInfo, Task>? onInfo = null, CancellationToken cancellationToken = default)
    {
        using var deadline = new CancellationTokenSource();
        if (limits.MoveTimeMs is { } ms) deadline.CancelAfter(TimeSpan.FromMilliseconds(ms) + AnswerGrace);
        UciInfo? best = null;
        try
        {
            SetPosition(moves, start);
            Send(limits.GoCommand());
            using var stop = cancellationToken.Register(() =>
            {
                try { Send("stop"); } catch (Exception e) when (e is IOException or InvalidOperationException) { }
                deadline.CancelAfter(StopTimeout);
            });
            while (true)
            {
                var line = await ReadLineAsync(deadline.Token);
                if (line.StartsWith("bestmove", StringComparison.Ordinal))
                    return new SearchResult(line.Split(' ', StringSplitOptions.RemoveEmptyEntries).ElementAtOrDefault(1) ?? "", best);
                if (!UciInfo.TryParse(line, out var info)) continue;
                if (info.MultiPv == 1) best = info;
                if (onInfo is not null) await onInfo(info);
            }
        }
        catch (OperationCanceledException) when (deadline.IsCancellationRequested)
        {
            throw new EngineException("The Engine stopped answering.");
        }
        catch (Exception e) when (e is ChannelClosedException or IOException or InvalidOperationException)
        {
            throw new EngineException("The Engine stopped unexpectedly.", e);
        }
    }

    /// <summary>The next output line. Throws ChannelClosedException once the process has ended.</summary>
    private ValueTask<string> ReadLineAsync(CancellationToken cancellationToken = default) =>
        _output.Reader.ReadAsync(cancellationToken);

    /// <summary>Reads (and drops) lines up to and including the first that matches.</summary>
    private async Task ReadUntilAsync(Func<string, bool> match, CancellationToken cancellationToken = default)
    {
        while (!match(await ReadLineAsync(cancellationToken))) { }
    }

    private async Task PumpOutputAsync()
    {
        try
        {
            while (await _process.StandardOutput.ReadLineAsync() is { } line)
                _output.Writer.TryWrite(line);
        }
        catch (Exception e) when (e is IOException or ObjectDisposedException or InvalidOperationException) { }
        _output.Writer.TryComplete();
    }

    public async ValueTask DisposeAsync()
    {
        if (Interlocked.Exchange(ref _disposed, 1) == 1) return;
        try
        {
            if (!_process.HasExited)
            {
                try { Send("quit"); } catch (IOException) { }
                using var grace = new CancellationTokenSource(TimeSpan.FromSeconds(2));
                try { await _process.WaitForExitAsync(grace.Token); }
                catch (OperationCanceledException) { _process.Kill(entireProcessTree: true); }
            }
        }
        catch (InvalidOperationException) { } // already gone
        finally
        {
            _process.Dispose();
            Disposed?.Invoke(this);
        }
    }
}
