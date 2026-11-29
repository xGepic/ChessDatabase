using ChessDatabase.Api.Collection;
using Microsoft.EntityFrameworkCore;
using static ChessDatabase.Api.ApiResults;

namespace ChessDatabase.Api.Engines;

/// <param name="InteractiveSecondsLimit">Interactive Analysis search time; null means no limit.</param>
/// <param name="AnalysisSecondsPerMove">Game Analysis time per position.</param>
public sealed record EngineDto(
    string Name, string Path, int Threads, int HashMb, int MultiPv, int? InteractiveSecondsLimit,
    double AnalysisSecondsPerMove, string? ReportedName);

/// <param name="Path">The executable; empty clears it. Surrounding quotes (from "Copy as path") are ignored.</param>
/// <param name="Arguments">Leaving it out keeps the stored arguments.</param>
/// <param name="InteractiveSecondsLimit">Null means no limit (the default).</param>
/// <param name="AnalysisSecondsPerMove">Leaving it out keeps the stored time.</param>
public sealed record SaveEngineRequest(
    string? Path, string? Arguments, int Threads, int HashMb, int MultiPv,
    int? InteractiveSecondsLimit = null, double? AnalysisSecondsPerMove = null);

/// <param name="CurrentPath">The program in the form now, if any: the dialog opens in its folder.</param>
public sealed record BrowseProgramRequest(string? CurrentPath);

/// <param name="Path">The chosen program; null when the Owner cancelled.</param>
public sealed record PickedProgramDto(string? Path);

/// <summary>The one Engine, Stockfish: its program and the settings Interactive Analysis and Game Analysis run with.</summary>
public static class EngineEndpoints
{
    public const int MaxThreads = 1024;
    public const int MaxHashMb = 262_144;
    public const int MaxLines = 3;
    public const int MaxSecondsLimit = 3600;

    public static void MapEngineEndpoints(this IEndpointRouteBuilder app)
    {
        var engine = app.MapGroup("/api/engine");

        engine.MapGet("/", async (CollectionDbContext db) => ToDto(await db.StockfishAsync()));

        engine.MapPut("/", async (SaveEngineRequest body, CollectionDbContext db, EngineHost host) =>
        {
            var stockfish = await db.Engines.SingleAsync(e => e.Id == EngineRecord.StockfishId);
            if (await ApplyAsync(stockfish, body, host) is { } problem) return problem;
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(stockfish));
        });

        // POST, so only the app's own pages can open a dialog (LocalOnly refuses other sites' posts).
        engine.MapPost("/browse", async (BrowseProgramRequest body, IFilePicker picker, FileDialogGate dialogs, CancellationToken cancellationToken) =>
        {
            if (!await dialogs.Gate.WaitAsync(0, cancellationToken))
                return Results.Problem("A file dialog is already open.", statusCode: StatusCodes.Status409Conflict);
            try
            {
                var request = new FilePickRequest(
                    "Choose the Stockfish program", "Programs (*.exe)|*.exe|All files (*.*)|*.*", InitialFolder(body.CurrentPath));
                return Results.Ok(new PickedProgramDto(await picker.PickFileAsync(request, cancellationToken)));
            }
            catch (InvalidOperationException e)
            {
                return Invalid("path", e.Message);
            }
            finally
            {
                dialogs.Gate.Release();
            }
        });
    }

    /// <summary>Checks the request and copies it onto the definition; a 400 problem when it is not valid.</summary>
    private static async Task<IResult?> ApplyAsync(EngineRecord engine, SaveEngineRequest body, EngineHost host)
    {
        var errors = new Dictionary<string, string[]>();
        if (body.Threads is < 1 or > MaxThreads) errors["threads"] = [$"Threads run from 1 to {MaxThreads}."];
        if (body.HashMb is < 1 or > MaxHashMb) errors["hashMb"] = [$"Hash runs from 1 to {MaxHashMb} MB."];
        if (body.MultiPv is < 1 or > MaxLines) errors["multiPv"] = [$"The Engine shows 1 to {MaxLines} lines."];
        if (body.InteractiveSecondsLimit is < 1 or > MaxSecondsLimit)
            errors["interactiveSecondsLimit"] = [$"The time limit runs from 1 to {MaxSecondsLimit} seconds; leave it empty for none."];
        if (body.AnalysisSecondsPerMove is { } time && !AnalysisTime.IsValid(time))
            errors["analysisSecondsPerMove"] = [AnalysisTime.RangeMessage];

        var path = (body.Path ?? "").Trim().Trim('"').Trim();
        var arguments = body.Arguments ?? engine.Arguments;
        string? reportedName = null;
        if (path.Length > 0 && errors.Count == 0)
        {
            if (!Path.IsPathFullyQualified(path) || !File.Exists(path))
                errors["path"] = [$"There is no file at {path}."];
            else
            {
                try
                {
                    reportedName = await host.ProbeAsync(path, arguments);
                }
                catch (EngineException)
                {
                    errors["path"] = [$"{UciEngine.NotAnEngine} Choose the Stockfish program (an .exe file)."];
                }
            }
        }
        if (errors.Count > 0) return Results.ValidationProblem(errors);

        engine.Path = path;
        engine.Arguments = arguments;
        engine.Threads = body.Threads;
        engine.HashMb = body.HashMb;
        engine.MultiPv = body.MultiPv;
        engine.InteractiveSecondsLimit = body.InteractiveSecondsLimit;
        if (body.AnalysisSecondsPerMove is { } seconds) engine.AnalysisMsPerMove = AnalysisTime.ToMs(seconds);
        engine.ReportedName = reportedName;
        return null;
    }

    /// <summary>The current program's folder when there is one, otherwise Downloads, where a new engine usually lands.</summary>
    private static string InitialFolder(string? currentPath)
    {
        var path = (currentPath ?? "").Trim().Trim('"').Trim();
        if (path.Length > 0 && Path.IsPathFullyQualified(path) && Path.GetDirectoryName(path) is { } folder && Directory.Exists(folder))
            return folder;
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
    }

    private static EngineDto ToDto(EngineRecord e) =>
        new(e.Name, e.Path, e.Threads, e.HashMb, e.MultiPv, e.InteractiveSecondsLimit,
            AnalysisTime.ToSeconds(e.AnalysisMsPerMove), e.ReportedName);
}
