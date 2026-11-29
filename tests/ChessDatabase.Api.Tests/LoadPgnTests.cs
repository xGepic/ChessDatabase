using System.Net;
using System.Net.Http.Json;

namespace ChessDatabase.Api.Tests;

public class LoadPgnTests
{
    private static Task<HttpResponseMessage> LoadAsync(HttpClient client, int gameId, string pgn) =>
        client.PostAsJsonAsync($"/api/games/{gameId}/moves/pgn", new { pgn });

    [Fact]
    public async Task A_new_game_takes_over_the_moves_variations_and_annotations_of_pasted_pgn()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var game = await client.CreateGameAsync(opponent: "Huber, Thomas", result: "1-0");

        var response = await LoadAsync(client, game.Id,
            "[Event \"Somewhere else\"]\n[White \"A\"]\n[Black \"B\"]\n\n1. e4 {Best by test} e5 (1... c5 2. Nf3) 2. Sf3!? Sc6 1-0");

        response.EnsureSuccessStatusCode();
        var loaded = (await response.Content.ReadFromJsonAsync<GameDto>())!;
        Assert.Equal(["e4", "e5", "Nf3", "Nc6"], MainLine(loaded));
        Assert.Equal(2, loaded.Nodes.Count(n => n.Ply == 2)); // e5 and the Variation c5
        Assert.Equal("Best by test", loaded.Nodes.Single(n => n.San == "e4").CommentAfter);
        var e5 = loaded.Nodes.Single(n => n.San == "e5");
        Assert.Equal([5], loaded.Nodes.Single(n => n.ParentId == e5.Id).Nags);
        Assert.Equal("C44", loaded.Eco);
        // The details entered by hand stay; the PGN tags don't override them.
        Assert.Null(loaded.Event);
        Assert.Equal("Huber, Thomas", loaded.Opponent.Name);
    }

    [Fact]
    public async Task Plain_movetext_without_tags_is_enough()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var game = await client.CreateGameAsync();

        (await LoadAsync(client, game.Id, "1. d4 d5 2. c4")).EnsureSuccessStatusCode();

        Assert.Equal(["d4", "d5", "c4"], MainLine(await client.GetGameAsync(game.Id)));
    }

    [Theory]
    [InlineData("1. e4 e5 2. Ke3", "not legal")]
    [InlineData("1. e4 e5 *\n\n[White \"X\"]\n\n1. d4 *", "2 Games")]
    [InlineData("[FEN \"8/8/8/8/8/8/8/K6k w - - 0 1\"]\n\n1. Kb1 *", "custom starting position")]
    [InlineData("   ", "Paste")]
    public async Task Pgn_that_cannot_become_this_games_moves_is_refused_and_nothing_changes(string pgn, string reason)
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var game = await client.CreateGameAsync();

        var response = await LoadAsync(client, game.Id, pgn);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(reason, await response.Content.ReadAsStringAsync());
        Assert.Empty((await client.GetGameAsync(game.Id)).Nodes);
    }

    [Fact]
    public async Task A_game_that_already_has_moves_keeps_them()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var game = await client.CreateGameAsync();
        await client.PlayMainLineAsync(game.Id, "e4");

        var response = await LoadAsync(client, game.Id, "1. d4 d5");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(["e4"], MainLine(await client.GetGameAsync(game.Id)));
    }

    private static List<string> MainLine(GameDto game)
    {
        var line = new List<string>();
        var next = game.FirstMoves.FirstOrDefault(-1);
        while (next != -1)
        {
            var node = game.Nodes.Single(n => n.Id == next);
            line.Add(node.San);
            next = node.Children.FirstOrDefault(-1);
        }
        return line;
    }
}
