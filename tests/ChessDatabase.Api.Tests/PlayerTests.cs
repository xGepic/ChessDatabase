using System.Net.Http.Json;

namespace ChessDatabase.Api.Tests;

public class PlayerTests
{
    [Fact]
    public async Task Autocomplete_suggests_existing_players_matching_the_typed_text()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        await client.CreateGameAsync(opponent: "Huber, Thomas");
        await client.CreateGameAsync(opponent: "Berger, Anna");
        await client.CreateGameAsync(opponent: "Schuster, Paul");

        var suggestions = await client.GetFromJsonAsync<List<PlayerDto>>("/api/players?search=ber");

        Assert.Equal(["Berger, Anna", "Huber, Thomas"], suggestions!.Select(p => p.Name));
    }
}
