using System.Net;
using System.Net.Http.Json;

namespace ChessDatabase.Api.Tests;

public class PlayerListTests
{
    /// <summary>
    /// Four Games against Huber and one against someone else:
    /// 2024-01-10 Owner White 1-0, Huber unrated, 1.e4 e5 (C20)
    /// 2024-03-05 Owner Black ½-½, Huber 1850, 1.e4 c5 (B20)
    /// 2024-06-20 Owner White 0-1, Huber 1900, 1.e4 e5 2.Nf3 (C40)
    /// no date    Owner Black 0-1 (a win), Huber 1880, 1.d4 d5 (D00)
    /// </summary>
    private static async Task<(HttpClient Client, int Huber, int[] GameIds)> SeedAsync(CollectionFactory factory)
    {
        var client = factory.CreateClient();
        await client.SetOwnerNameAsync("Max Mustermann");
        var huber = await client.CreatePlayerAsync("Huber, Thomas");
        var other = await client.CreatePlayerAsync("Someone, Else");
        var ids = new List<int>
        {
            await GameAsync(client, huber.Id, "white", "1-0", "2024-01-10", whiteElo: 2000, blackElo: null, "e4", "e5"),
            await GameAsync(client, huber.Id, "black", "1/2-1/2", "2024-03-05", whiteElo: 1850, blackElo: 2010, "e4", "c5"),
            await GameAsync(client, huber.Id, "white", "0-1", "2024-06-20", whiteElo: 2020, blackElo: 1900, "e4", "e5", "Nf3"),
            await GameAsync(client, huber.Id, "black", "0-1", null, whiteElo: 1880, blackElo: 2030, "d4", "d5"),
        };
        await GameAsync(client, other.Id, "white", "1-0", "2024-02-01", whiteElo: 2000, blackElo: 2100, "c4");
        return (client, huber.Id, [.. ids]);
    }

    private static async Task<int> GameAsync(
        HttpClient client, int opponentId, string ownerColour, string result, string? date, int? whiteElo, int? blackElo, params string[] moves)
    {
        var response = await client.PostAsJsonAsync("/api/games", new { ownerColour, opponentId, result, date, whiteElo, blackElo });
        response.EnsureSuccessStatusCode();
        var game = (await response.Content.ReadFromJsonAsync<GameDto>())!;
        await client.PlayMainLineAsync(game.Id, moves);
        return game.Id;
    }

    [Fact]
    public async Task The_Players_list_searches_and_shows_each_score()
    {
        using var factory = new CollectionFactory();
        var (client, huber, _) = await SeedAsync(factory);

        var all = (await client.GetFromJsonAsync<List<PlayerRowDto>>("/api/players/overview"))!;
        var found = (await client.GetFromJsonAsync<List<PlayerRowDto>>("/api/players/overview?search=hub"))!;

        Assert.Equal(["Huber, Thomas", "Someone, Else"], all.Select(p => p.Name)); // most Games first
        var row = Assert.Single(found);
        Assert.Equal((huber, 4, 62.5, "2024-06-20"), (row.Id, row.Score.Games, row.Score.Percent, row.LastDate));
    }

    [Fact]
    public async Task The_Players_list_puts_the_most_played_first_then_goes_by_name()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        await client.SetOwnerNameAsync("Max Mustermann");
        foreach (var (name, games) in new[] { ("Aigner, Anna", 1), ("Zeller, Zoe", 3), ("Berger, Ben", 1), ("Moser, Max", 2) })
        {
            var player = await client.CreatePlayerAsync(name);
            for (var i = 0; i < games; i++)
                (await client.PostAsJsonAsync("/api/games", new { ownerColour = "white", opponentId = player.Id, result = "1-0" })).EnsureSuccessStatusCode();
        }

        var all = (await client.GetFromJsonAsync<List<PlayerRowDto>>("/api/players/overview"))!;

        Assert.Equal(["Zeller, Zoe", "Moser, Max", "Aigner, Anna", "Berger, Ben"], all.Select(p => p.Name));
    }

    [Fact]
    public async Task The_Players_list_shows_the_title_from_the_newest_Game_that_gives_one()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        await client.SetOwnerNameAsync("Max Mustermann");
        var huber = await client.CreatePlayerAsync("Huber, Thomas");
        foreach (var (date, title) in new[] { ("2024-01-10", "FM"), ("2024-03-05", "IM"), ("2024-06-20", (string?)null) })
            (await client.PostAsJsonAsync("/api/games", new { ownerColour = "white", opponentId = huber.Id, result = "1-0", date, opponentTitle = title }))
                .EnsureSuccessStatusCode();
        await client.CreatePlayerAsync("Someone, Else");
        var other = await client.CreatePlayerAsync("Untitled, Player");
        (await client.PostAsJsonAsync("/api/games", new { ownerColour = "white", opponentId = other.Id, result = "1-0" })).EnsureSuccessStatusCode();

        var all = (await client.GetFromJsonAsync<List<PlayerRowDto>>("/api/players/overview"))!;

        Assert.Equal("IM", all.Single(p => p.Id == huber.Id).Title);
        Assert.Null(all.Single(p => p.Id == other.Id).Title);
    }

    [Fact]
    public async Task A_FIDE_ID_can_be_recorded()
    {
        using var factory = new CollectionFactory();
        var (client, huber, _) = await SeedAsync(factory);

        var put = await client.PutAsJsonAsync($"/api/players/{huber}", new { name = "Huber, Thomas", fideId = " 1601234 " });

        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        var row = (await client.GetFromJsonAsync<List<PlayerRowDto>>("/api/players/overview"))!.Single(p => p.Id == huber);
        Assert.Equal("1601234", row.FideId);
    }

    [Theory]
    [InlineData("", "1601234", "name")]
    [InlineData("Huber, Thomas", "16-01", "fideId")]
    [InlineData("Someone, Else", "", "name")]
    public async Task Invalid_details_are_refused(string name, string fideId, string field)
    {
        using var factory = new CollectionFactory();
        var (client, huber, _) = await SeedAsync(factory);

        var put = await client.PutAsJsonAsync($"/api/players/{huber}", new { name, fideId });

        Assert.Equal(HttpStatusCode.BadRequest, put.StatusCode);
        Assert.Contains($"\"{field}\"", await put.Content.ReadAsStringAsync());
    }

}

public sealed record ScoreDto(int Games, int Wins, int Draws, int Losses, double Percent);

public sealed record PlayerRowDto(int Id, string Name, string? FideId, ScoreDto Score, string? LastDate, string? Title);
