using System.Net;
using System.Net.Http.Json;

namespace ChessDatabase.Api.Tests;

public class TournamentTests
{
    [Fact]
    public async Task A_tournament_lists_its_Games_in_round_order_with_the_Owners_score()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var r2 = await client.CreateGameAsync(opponent: "Two, Player", whiteElo: 1600, blackElo: 1700, result: "1/2-1/2", date: "2026-05-15");
        var r10 = await client.CreateGameAsync(opponent: "Ten, Player", whiteElo: 1600, blackElo: null, result: "0-1", date: "2026-05-18");
        var r1 = await client.CreateGameAsync(opponent: "One, Player", whiteElo: 1600, blackElo: 1500, result: "1-0", date: "2026-05-14");
        await client.UpdateDetailsAsync(r2, new { @event = "Stockerau Open 2026", round = "2" });
        await client.UpdateDetailsAsync(r10, new { @event = "stockerau open 2026", round = "10" }); // same Event, other case
        await client.UpdateDetailsAsync(r1, new { @event = "Stockerau Open 2026", round = "1" });

        var rows = (await client.GetFromJsonAsync<List<TournamentRowDto>>("/api/tournaments"))!;
        var row = Assert.Single(rows);
        Assert.Equal(("Stockerau Open 2026", "2026-05-14", "2026-05-18"), (row.Name, row.From, row.To));
        Assert.Equal(new ScoreDto(3, 1, 1, 1, 50), row.Score);
        Assert.Equal(1600, row.AverageOpponentElo); // the unrated Opponent is left out
        Assert.Equal(1793, row.Performance); // 1½ of 2 against 1600 on average: 75%, +193

        var tournament = (await client.GetFromJsonAsync<TournamentDto>($"/api/tournaments/{row.Id}"))!;
        Assert.Equal([r1.Id, r2.Id, r10.Id], tournament.Games.Select(g => g.Id));
        Assert.Equal(1793, tournament.Performance);
    }

    [Fact]
    public async Task Ticked_Games_go_into_a_tournament_at_once_and_can_leave_it_again()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var a = await client.CreateGameAsync(opponent: "A, Player");
        var b = await client.CreateGameAsync(opponent: "B, Player");
        var c = await client.CreateGameAsync(opponent: "C, Player");

        (await client.PutAsJsonAsync("/api/games/event", new { gameIds = new[] { a.Id, b.Id }, @event = "Club League 2025/26" })).EnsureSuccessStatusCode();

        var games = await client.ListGamesAsync();
        Assert.Equal(["Club League 2025/26", "Club League 2025/26", null],
            new[] { a.Id, b.Id, c.Id }.Select(id => games.Single(g => g.Id == id).Event?.Name));

        (await client.PutAsJsonAsync("/api/games/event", new { gameIds = new[] { b.Id }, @event = "" })).EnsureSuccessStatusCode();
        var tournament = Assert.Single((await client.GetFromJsonAsync<List<TournamentRowDto>>("/api/tournaments"))!);
        Assert.Equal(1, tournament.Score.Games);
    }

    [Fact]
    public async Task Setting_a_tournament_needs_existing_Games()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync("/api/games/event", new { gameIds = Array.Empty<int>(), @event = "X" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync("/api/games/event", new { gameIds = new[] { 99 }, @event = "X" })).StatusCode);
    }

    [Fact]
    public async Task Recent_Event_suggestions_put_the_last_used_first_and_skip_empty_Events()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        var older = await client.CreateGameAsync(opponent: "A, Player");
        var newer = await client.CreateGameAsync(opponent: "B, Player");
        var moved = await client.CreateGameAsync(opponent: "C, Player");
        await client.UpdateDetailsAsync(older, new { @event = "Zonal 2025" });
        await client.UpdateDetailsAsync(newer, new { @event = "Abbey Cup 2026" });
        await client.UpdateDetailsAsync(moved, new { @event = "Typo Opne" });
        await client.UpdateDetailsAsync(moved, new { @event = "Abbey Cup 2026" }); // "Typo Opne" is now empty

        var recent = (await client.GetFromJsonAsync<List<NamedDto>>("/api/events?recent=true"))!;

        Assert.Equal(["Abbey Cup 2026", "Zonal 2025"], recent.Select(e => e.Name));
    }
}

public sealed record TournamentRowDto(int Id, string Name, string? From, string? To, ScoreDto Score, double? AverageOpponentElo, int? Performance);

public sealed record TournamentDto(
    int Id, string Name, string? From, string? To, ScoreDto Score, double? AverageOpponentElo, int? Performance, List<GameSummaryDto> Games);
