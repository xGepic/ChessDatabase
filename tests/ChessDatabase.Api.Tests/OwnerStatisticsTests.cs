using System.Net;
using System.Net.Http.Json;

namespace ChessDatabase.Api.Tests;

public class OwnerStatisticsTests
{
    /// <summary>
    /// G1 2024-01-10 White 1-0  me 2000 vs 1900, 90+30, 1.e4 e5 (C20)
    /// G2 2024-02-10 Black ½-½  me 2010 vs 1950, 90+30, 1.e4 c5 (B20)
    /// G3 2024-03-10 White 0-1  me 2020 vs unrated, 15+10, 1.e4 e5 (C20)
    /// G4 2024-04-10 Black 0-1  me 2030 vs 1800, 90+30, 1.d4 d5 (D00)
    /// G5 2024-05-10 White 1-0  me unrated vs 1700, 90+30, Scholar's Mate, analysed (my Accuracy 88.0)
    /// </summary>
    private static async Task<(HttpClient Client, int[] Ids, FakeEngine Engine)> SeedAsync(CollectionFactory factory)
    {
        var client = factory.CreateClient();
        await client.SetOwnerNameAsync("Max Mustermann");
        var engine = GameAnalysisTests.ScholarsMateEngine();
        await client.UseAsync(engine);
        var ids = new[]
        {
            await GameAsync(client, "white", "1-0", "2024-01-10", 2000, 1900, "90+30", "e4", "e5"),
            await GameAsync(client, "black", "1/2-1/2", "2024-02-10", 1950, 2010, "90+30", "e4", "c5"),
            await GameAsync(client, "white", "0-1", "2024-03-10", 2020, null, "15+10", "e4", "e5"),
            await GameAsync(client, "black", "0-1", "2024-04-10", 1800, 2030, "90+30", "d4", "d5"),
            await GameAsync(client, "white", "1-0", "2024-05-10", null, 1700, "90+30", "e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"),
        };
        await client.PostAsJsonAsync($"/api/games/{ids[4]}/analysis", new { });
        await client.WaitForAssessmentAsync(ids[4]);
        return (client, ids, engine);
    }

    private static async Task<int> GameAsync(
        HttpClient client, string ownerColour, string result, string date, int? whiteElo, int? blackElo, string timeControl, params string[] moves)
    {
        var opponent = await client.CreatePlayerAsync($"Opponent {Guid.NewGuid():N}");
        var response = await client.PostAsJsonAsync("/api/games", new { ownerColour, opponentId = opponent.Id, result, date, whiteElo, blackElo });
        response.EnsureSuccessStatusCode();
        var game = (await response.Content.ReadFromJsonAsync<GameDto>())!;
        await client.UpdateDetailsAsync(game, new { timeControl });
        await client.PlayMainLineAsync(game.Id, moves);
        return game.Id;
    }

    [Fact]
    public async Task Scores_overall_by_colour_and_by_opening_and_colour()
    {
        using var factory = new CollectionFactory();
        var (client, _, engine) = await SeedAsync(factory);
        using var _e = engine;

        var stats = await client.OwnerStatisticsAsync();

        Assert.Equal(new ScoreDto(5, 3, 1, 1, 70), stats.Score);
        Assert.Equal(new ScoreDto(3, 2, 0, 1, 66.7), stats.White);
        Assert.Equal(new ScoreDto(2, 1, 1, 0, 75), stats.Black);
        Assert.Equal(
            [("C20", "white", new ScoreDto(3, 2, 0, 1, 66.7)), ("B20", "black", new ScoreDto(1, 0, 1, 0, 50)), ("D00", "black", new ScoreDto(1, 1, 0, 0, 100))],
            stats.Openings.Select(o => (o.Eco, o.OwnerColour, o.Score)));
    }

    [Fact]
    public async Task Each_opening_lists_its_Games_newest_first()
    {
        using var factory = new CollectionFactory();
        var (client, ids, engine) = await SeedAsync(factory);
        using var _e = engine;

        var stats = await client.OwnerStatisticsAsync();

        Assert.Equal(
            [[ids[4], ids[2], ids[0]], [ids[1]], [ids[3]]],
            stats.Openings.Select(o => o.Games.Select(g => g.Id).ToArray()));
    }

    [Fact]
    public async Task The_average_opponent_rating_leaves_unrated_Opponents_out()
    {
        using var factory = new CollectionFactory();
        var (client, ids, engine) = await SeedAsync(factory);
        using var _e = engine;

        var stats = await client.OwnerStatisticsAsync();

        Assert.Equal(1837.5, stats.AverageOpponentElo);
        Assert.Equal(4, stats.RatedOpponentGames);
    }

    [Fact]
    public async Task Highlights_pick_out_the_best_win_and_draw_and_the_shortest_and_longest_Game()
    {
        using var factory = new CollectionFactory();
        var (client, ids, engine) = await SeedAsync(factory);
        using var _e = engine;

        var h = (await client.OwnerStatisticsAsync()).Highlights;

        Assert.Equal(ids[0], h.BestWin!.Id); // 1900; G4 (1800) and G5 (1700) were wins too
        Assert.Equal(ids[1], h.BestDraw!.Id);
        Assert.Null(h.WorstLoss); // the only loss was against an unrated Opponent
        // G1 to G4 are one move each: the newest of them counts. Scholar's Mate (seven half-moves) is four.
        Assert.Equal((ids[3], 1), (h.ShortestGame!.Game.Id, h.ShortestGame.Moves));
        Assert.Equal((ids[4], 4), (h.LongestGame!.Game.Id, h.LongestGame.Moves));
    }

    [Fact]
    public async Task The_worst_loss_is_the_lowest_rated_Opponent_and_Games_without_moves_have_no_length()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        await client.SetOwnerNameAsync("Max Mustermann");
        var bestWin = await GameAsync(client, "white", "1-0", "2024-01-10", 1900, 2200, "90+30");
        await GameAsync(client, "white", "1-0", "2024-02-10", 2000, 2100, "90+30");
        await GameAsync(client, "black", "1-0", "2024-03-10", 1500, 1950, "90+30");
        var worst = await GameAsync(client, "white", "0-1", "2024-04-10", 1950, 1400, "90+30");

        var h = (await client.OwnerStatisticsAsync()).Highlights;

        Assert.Equal(bestWin, h.BestWin!.Id);
        Assert.Equal(worst, h.WorstLoss!.Id);
        Assert.Null(h.BestDraw);
        Assert.Null(h.ShortestGame);
        Assert.Null(h.LongestGame);
    }

    [Fact]
    public async Task The_date_range_applies_to_every_figure()
    {
        using var factory = new CollectionFactory();
        var (client, ids, engine) = await SeedAsync(factory);
        using var _e = engine;

        var stats = await client.OwnerStatisticsAsync("from=2024-02&to=2024-04");

        Assert.Equal(new ScoreDto(3, 1, 1, 1, 50), stats.Score);
        Assert.Equal(ids[3], stats.Highlights.ShortestGame!.Game.Id);
        Assert.Equal(ids[3], stats.Highlights.LongestGame!.Game.Id); // Scholar's Mate is outside the range
        Assert.Equal(1875, stats.AverageOpponentElo);
    }

    [Fact]
    public async Task The_performance_rating_is_over_every_Game_against_a_rated_Opponent()
    {
        using var factory = new CollectionFactory();
        var (client, _, engine) = await SeedAsync(factory);
        using var _e = engine;

        var stats = await client.OwnerStatisticsAsync();

        // G1, G2, G4 and G5 (G3's Opponent is unrated): 3½/4 = 88% against 1838 on average, +336.
        Assert.Equal(2174, stats.Performance);
    }

    [Fact]
    public async Task The_average_Accuracy_is_the_Owners_over_the_analysed_Games_by_colour()
    {
        using var factory = new CollectionFactory();
        var (client, _, engine) = await SeedAsync(factory);
        using var _e = engine;

        var stats = await client.OwnerStatisticsAsync();

        // Only G5 is analysed, with White: the Owner's.
        Assert.Equal(new AccuracyDto(88.0, 88.0, null, 1, 1, 0), stats.Accuracy);
    }

    [Fact]
    public async Task The_best_tournament_is_the_best_performance_with_three_rated_Games_or_more()
    {
        using var factory = new CollectionFactory();
        var (client, ids, engine) = await SeedAsync(factory);
        using var _e = engine;
        (await client.PutAsJsonAsync("/api/games/event", new { gameIds = new[] { ids[0], ids[1], ids[3] }, @event = "Spring Open" })).EnsureSuccessStatusCode();
        // Two wins, but only one of them against a rated Opponent: not enough for a tournament.
        (await client.PutAsJsonAsync("/api/games/event", new { gameIds = new[] { ids[4], ids[2] }, @event = "Club Blitz" })).EnsureSuccessStatusCode();

        var best = (await client.OwnerStatisticsAsync()).Highlights.BestTournament;

        // 2½/3 = 83% against 1883 on average, +273.
        Assert.NotNull(best);
        Assert.Equal(("Spring Open", 2156), (best.Name, best.Performance));
    }

    [Fact]
    public async Task Without_events_or_analyses_those_figures_are_empty()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        await client.SetOwnerNameAsync("Max Mustermann");

        var stats = await client.OwnerStatisticsAsync();

        Assert.Null(stats.Performance);
        Assert.Equal(new AccuracyDto(null, null, null, 0, 0, 0), stats.Accuracy);
        Assert.Null(stats.Highlights.BestTournament);
    }

    [Fact]
    public async Task An_invalid_filter_is_refused()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/statistics/owner?from=March")).StatusCode);
    }
}

public sealed record OwnerOpeningScoreDto(string? Eco, string? Name, string OwnerColour, ScoreDto Score, List<GameSummaryDto> Games);

public sealed record OwnerStatisticsDto(
    ScoreDto Score, ScoreDto White, ScoreDto Black, List<OwnerOpeningScoreDto> Openings,
    double? AverageOpponentElo, int RatedOpponentGames, int? Performance, AccuracyDto Accuracy, HighlightsDto Highlights);

public sealed record AccuracyDto(double? Overall, double? White, double? Black, int Games, int WhiteGames, int BlackGames);


public sealed record GameLengthDto(GameSummaryDto Game, int Moves);

public sealed record HighlightsDto(
    GameSummaryDto? BestWin, GameSummaryDto? BestDraw, GameSummaryDto? WorstLoss, GameLengthDto? ShortestGame, GameLengthDto? LongestGame,
    TournamentRowDto? BestTournament);

public static class OwnerStatisticsTestExtensions
{
    public static async Task<OwnerStatisticsDto> OwnerStatisticsAsync(this HttpClient client, string query = "") =>
        (await client.GetFromJsonAsync<OwnerStatisticsDto>($"/api/statistics/owner?{query}", AssessmentJson.Options))!;
}
