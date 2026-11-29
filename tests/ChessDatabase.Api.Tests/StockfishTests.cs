using System.Diagnostics;
using System.Net.Http.Json;
using ChessDatabase.Api.Engines;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace ChessDatabase.Api.Tests;

/// <summary>
/// Runs only when the environment variable STOCKFISH_PATH names a Stockfish executable.
/// Select the category with: dotnet test --filter Category=Stockfish
/// </summary>
public sealed class StockfishFactAttribute : FactAttribute
{
    public static string? Path => Environment.GetEnvironmentVariable("STOCKFISH_PATH");

    public StockfishFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Path)) Skip = "Set STOCKFISH_PATH to run the real Stockfish checks.";
    }
}

[Trait("Category", "Stockfish")]
public class StockfishTests(ITestOutputHelper output)
{
    [StockfishFact]
    public async Task Real_Stockfish_analyses_the_starting_position_and_stops()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var save = await client.PutEngineAsync(new { path = StockfishFactAttribute.Path, threads = 1, hashMb = 16, multiPv = 3 });
        save.EnsureSuccessStatusCode();
        await using var analysis = await factory.ConnectAnalysisAsync();

        await analysis.AnalyseAsync(1);
        var update = await analysis.WaitForAsync(u => u.Lines.Count == 3 && u.Lines[0].Depth >= 8);
        await analysis.StopAsync();

        Assert.All(update.Lines, l => Assert.InRange(l.Cp ?? 0, -150, 150));
        Assert.Empty(factory.Services.GetRequiredService<EngineHost>().RunningProcessIds);
    }

    /// <summary>The Opera Game (Morphy, Paris 1858), 33 plies ending in mate.</summary>
    private const string OperaGame =
        "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 " +
        "10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0";

    [StockfishFact]
    public async Task Real_Stockfish_with_many_threads_analyses_every_position_of_a_game()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        (await client.PutEngineAsync(new { path = StockfishFactAttribute.Path, threads = 16, hashMb = 1024, multiPv = 3 })).EnsureSuccessStatusCode();
        var game = await client.CreateGameAsync();
        await client.LoadPgnAsync(game.Id, OperaGame);

        var clock = Stopwatch.StartNew();
        (await client.PostAsJsonAsync($"/api/games/{game.Id}/analysis", new { })).EnsureSuccessStatusCode();
        AssessmentDto? assessment = null;
        while (assessment is null && clock.Elapsed < TimeSpan.FromMinutes(3))
        {
            var response = await client.GetAsync($"/api/games/{game.Id}/assessment");
            if (response.IsSuccessStatusCode) assessment = await response.Content.ReadFromJsonAsync<AssessmentDto>();
            else await Task.Delay(200);
        }
        output.WriteLine($"Game Analysis of 34 positions took {clock.Elapsed.TotalSeconds:0.0} s");

        Assert.NotNull(assessment);
        Assert.Equal(34, assessment.Positions.Count);
        Assert.Equal(0, assessment.Positions[^1].Mate); // checkmate, settled by the rules
        Assert.All(assessment.Positions[..^1], p => Assert.True(p.Cp is not null || p.Mate is not null));
        Assert.True(assessment.Moves[^1].Classification is null, "17.Rd8# is the best move");
        Assert.Empty(factory.Services.GetRequiredService<EngineHost>().RunningProcessIds);
    }
}
