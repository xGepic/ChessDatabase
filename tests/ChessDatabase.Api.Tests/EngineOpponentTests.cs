using System.Net;
using System.Net.Http.Json;

namespace ChessDatabase.Api.Tests;

/// <summary>Playing a position out against the Engine: one move at a time, perhaps held to an Elo.</summary>
public class EngineOpponentTests
{
    private static FakeEngine Engine() => new FakeEngine { Options = ["Threads", "Hash", "MultiPV", "UCI_LimitStrength", "UCI_Elo"] }
        .Answer(["e2e4"], "c7c5", "depth 12 multipv 1 score cp -30 pv c7c5 g1f3");

    [Fact]
    public async Task The_Engine_replies_at_the_strength_asked_for()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        using var engine = Engine();
        await client.UseAsync(engine);

        var response = await client.PostAsJsonAsync("/api/engine/move", new { moves = new[] { "e2e4" }, elo = 1600 });

        response.EnsureSuccessStatusCode();
        Assert.Equal(new EngineMoveDto("c7c5", "c5"), await response.Content.ReadFromJsonAsync<EngineMoveDto>());
        var commands = engine.Commands();
        Assert.Contains("setoption name UCI_LimitStrength value true", commands);
        Assert.Contains("setoption name UCI_Elo value 1600", commands);
        Assert.Contains("setoption name Hash value 64", commands); // a game needs no large hash
        Assert.Contains("position startpos moves e2e4", commands);
        Assert.Contains("go movetime 1000", commands);
    }

    [Fact]
    public async Task Without_an_Elo_the_Engine_plays_at_full_strength()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        using var engine = Engine();
        await client.UseAsync(engine);

        (await client.PostAsJsonAsync("/api/engine/move", new { moves = new[] { "e4" }, elo = (int?)null })).EnsureSuccessStatusCode();

        Assert.Contains("setoption name UCI_LimitStrength value false", engine.Commands());
        Assert.DoesNotContain(engine.Commands(), c => c.StartsWith("setoption name UCI_Elo", StringComparison.Ordinal));
    }

    [Fact]
    public async Task The_Engine_plays_on_from_a_set_up_position()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        using var engine = new FakeEngine().AnswerAt("5k2/8/4K3/8/8/8/R7/8 w - - 2 2", "a2a8", "depth 9 multipv 1 score cp 900 pv a2a8");
        await client.UseAsync(engine);

        var response = await client.PostAsJsonAsync("/api/engine/move", new { fen = "4k3/8/4K3/8/8/8/8/R7 w - - 0 1", moves = new[] { "a1a2", "e8f8" }, elo = (int?)null });

        response.EnsureSuccessStatusCode();
        Assert.Equal(new EngineMoveDto("a2a8", "Ra8+"), await response.Content.ReadFromJsonAsync<EngineMoveDto>());
        Assert.Contains("position fen 4k3/8/4K3/8/8/8/8/R7 w - - 0 1 moves a1a2 e8f8", engine.Commands());
    }

    [Fact]
    public async Task A_set_up_position_that_cannot_occur_is_refused()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        using var engine = Engine();
        await client.UseAsync(engine);

        var response = await client.PostAsJsonAsync("/api/engine/move", new { fen = "8/8/8/8/8/8/8/8 w - - 0 1", moves = Array.Empty<string>(), elo = (int?)null });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("fen", await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData(new[] { "e2e4" }, 1000)]                                  // weaker than Stockfish can play
    [InlineData(new[] { "e2e5" }, null)]                                   // not a legal move
    [InlineData(new[] { "f2f3", "e7e5", "g2g4", "d8h4" }, null)]           // White is mated: no move to play
    public async Task Impossible_requests_are_refused(string[] moves, int? elo)
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        using var engine = Engine();
        await client.UseAsync(engine);

        var response = await client.PostAsJsonAsync("/api/engine/move", new { moves, elo });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.DoesNotContain(engine.Commands(), c => c.StartsWith("go", StringComparison.Ordinal)); // the Engine is never asked
    }

    [Fact]
    public async Task Without_an_Engine_set_up_it_says_so()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/engine/move", new { moves = new[] { "e2e4" } });

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }
}

public sealed record EngineMoveDto(string Uci, string San);
