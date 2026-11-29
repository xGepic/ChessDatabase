using System.Net;
using System.Net.Http.Json;

namespace ChessDatabase.Api.Tests;

/// <summary>Cases found in the review of tickets 06–10.</summary>
public class ReviewFindingsTests
{
    private static async Task<HttpClient> OwnerClientAsync(CollectionFactory factory)
    {
        var client = factory.CreateClient();
        await client.SetOwnerNameAsync("Max Mustermann");
        return client;
    }

    [Fact]
    public async Task Multi_line_comments_survive_export_and_loading_back()
    {
        using var source = new CollectionFactory();
        var client = await OwnerClientAsync(source);
        var game = await client.CreateGameAsync();
        var e4 = (await client.PlayMainLineAsync(game.Id, "e4", "e5")).MainLine()[0].Id;
        await client.SetCommentAsync(game.Id, e4, "First line.\nSecond line.\n\nNew paragraph.");
        var pgn = await client.GetStringAsync($"/api/games/{game.Id}/pgn");

        using var target = new CollectionFactory();
        var targetClient = await OwnerClientAsync(target);
        var copy = await targetClient.LoadPgnAsync((await targetClient.CreateGameAsync()).Id, pgn);

        Assert.Equal("First line.\nSecond line.\n\nNew paragraph.", copy.MainLine()[0].CommentAfter);
    }

    [Fact]
    public async Task Line_breaks_inside_comments_of_other_programs_are_only_wrapping()
    {
        using var factory = new CollectionFactory();
        var client = await OwnerClientAsync(factory);

        var game = await client.LoadPgnAsync((await client.CreateGameAsync()).Id, "1. e4 {a long comment\nwrapped by the program} 1-0");
        Assert.Equal("a long comment wrapped by the program", game.MainLine()[0].CommentAfter);
    }

    [Fact]
    public async Task A_comment_with_a_closing_brace_is_refused_because_pgn_cannot_hold_it()
    {
        using var factory = new CollectionFactory();
        var client = await OwnerClientAsync(factory);
        var game = await client.CreateGameAsync();
        var e4 = (await client.PlayMainLineAsync(game.Id, "e4")).MainLine()[0].Id;

        var response = await client.PutAsJsonAsync($"/api/games/{game.Id}/moves/{e4}/comment", new { text = "set {x}" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("ecoFrom=B&ecoTo=B", "B90")]
    [InlineData("ecoFrom=B9&ecoTo=B9", "B90")]
    [InlineData("ecoTo=b", "B90|A20")]
    public async Task Short_eco_bounds_cover_their_whole_range(string query, string expected)
    {
        using var factory = new CollectionFactory();
        var client = await OwnerClientAsync(factory);
        await client.SeedPgnAsync(string.Join("\n\n",
            "[Date \"2025.03.01\"]\n[White \"Mustermann, Max\"]\n[Black \"A\"]\n[Result \"1-0\"]\n\n1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 1-0",
            "[Date \"2025.02.01\"]\n[White \"Mustermann, Max\"]\n[Black \"B\"]\n[Result \"1-0\"]\n\n1. c4 e5 1-0",
            "[Date \"2025.01.01\"]\n[White \"Mustermann, Max\"]\n[Black \"C\"]\n[Result \"1-0\"]\n\n1. e4 e6 1-0"));

        var games = (await client.GetFromJsonAsync<List<GameSummaryDto>>($"/api/games?{query}"))!;

        Assert.Equal(expected.Split('|'), games.Select(g => g.Eco));
    }

    [Fact]
    public async Task An_eco_bound_that_is_not_a_code_is_refused()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/games?ecoFrom=Z1")).StatusCode);
    }

}
