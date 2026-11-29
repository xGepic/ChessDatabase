using System.Net;
using System.Net.Http.Json;

namespace ChessDatabase.Api.Tests;

public class OpponentTitleTests
{
    [Fact]
    public async Task A_game_keeps_the_opponent_title_it_was_created_with_and_can_change_it()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var opponent = await client.CreatePlayerAsync("Huber, Thomas");

        var response = await client.PostAsJsonAsync("/api/games",
            new { ownerColour = "white", opponentId = opponent.Id, result = "1-0", opponentTitle = " FM " });
        response.EnsureSuccessStatusCode();
        var created = (await response.Content.ReadFromJsonAsync<GameDto>())!;
        Assert.Equal("FM", created.OpponentTitle);

        await client.UpdateDetailsAsync(created, new { opponentTitle = "IM" });
        Assert.Equal("IM", (await client.GetGameAsync(created.Id)).OpponentTitle);

        await client.UpdateDetailsAsync(created, new { opponentTitle = "" });
        Assert.Null((await client.GetGameAsync(created.Id)).OpponentTitle);
    }

    [Fact]
    public async Task A_title_longer_than_ten_characters_is_refused()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var opponent = await client.CreatePlayerAsync("Huber, Thomas");

        var response = await client.PostAsJsonAsync("/api/games",
            new { ownerColour = "white", opponentId = opponent.Id, result = "1-0", opponentTitle = "Grandmaster!" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task The_opponent_title_exports_on_the_opponent_side_and_imports_back()
    {
        using var source = new CollectionFactory();
        var sourceClient = source.CreateClient();
        await sourceClient.SetOwnerNameAsync("Max Mustermann");
        var opponent = await sourceClient.CreatePlayerAsync("Huber, Thomas");
        var response = await sourceClient.PostAsJsonAsync("/api/games",
            new { ownerColour = "black", opponentId = opponent.Id, result = "0-1", opponentTitle = "GM" });
        var game = (await response.Content.ReadFromJsonAsync<GameDto>())!;

        var pgn = await sourceClient.GetStringAsync($"/api/games/{game.Id}/pgn");
        Assert.Contains("[WhiteTitle \"GM\"]", pgn);
        Assert.DoesNotContain("BlackTitle", pgn);

        using var target = new CollectionFactory();
        var targetClient = target.CreateClient();
        await targetClient.SetOwnerNameAsync("Max Mustermann");
        await targetClient.ImportTextAsync(pgn);
        var imported = Assert.Single(await targetClient.ListGamesAsync());
        Assert.Equal("GM", (await targetClient.GetGameAsync(imported.Id)).OpponentTitle);
    }
}
