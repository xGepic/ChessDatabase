using System.Net.Http.Json;
using System.Text.Json;
using ChessDatabase.Api.Analysis;

namespace ChessDatabase.Api.Tests;

public class GameRatingsTests
{
    /// <summary>Sides whose Elo rises 20 a percentage point of Accuracy (1400 at 60%), each 50 above or below the line in turn.</summary>
    private static List<(double Accuracy, double Elo)> Sides(int count) =>
        [.. Enumerable.Range(0, count).Select(i => (60.0 + i, 1400.0 + 20 * i + (i % 2 == 0 ? 50 : -50)))];

    [Fact]
    public void The_line_through_the_Collections_sides_turns_an_Accuracy_into_an_Elo()
    {
        var fit = GameRatings.Fit.Of(Sides(30))!;

        Assert.Equal(1600, fit.Estimate(70));
        Assert.InRange(fit.Margin, 45, 55); // the scatter around the line
        Assert.Equal(30, fit.Sides);
        Assert.Null(fit.Estimate(null));
    }

    [Fact]
    public void Estimates_stay_near_the_Elos_the_fit_has_seen()
    {
        var fit = GameRatings.Fit.Of(Sides(30))!;

        // The Elos seen run from 1370 to 2010: estimates go at most 200 beyond.
        Assert.Equal(2210, fit.Estimate(150));
        Assert.Equal(1170, fit.Estimate(0));
    }

    [Fact]
    public void Without_enough_sides_or_a_rising_line_there_is_no_estimate()
    {
        Assert.Null(GameRatings.Fit.Of(Sides(GameRatings.MinSides - 1)));
        Assert.Null(GameRatings.Fit.Of([.. Sides(30).Select(p => (p.Accuracy, 3000 - p.Elo))]));            // falling: no sense
        Assert.Null(GameRatings.Fit.Of([.. Enumerable.Range(0, 30).Select(i => (60.0 + i, 1500.0 + i % 3))])); // all about the same Elo
    }

    [Fact]
    public async Task A_Collection_too_small_to_calibrate_shows_no_Game_rating()
    {
        using var factory = new CollectionFactory();
        var client = factory.CreateClient();
        using var engine = GameAnalysisTests.ScholarsMateEngine();
        await client.UseAsync(engine);
        var game = await client.CreateGameAsync(whiteElo: 1600, blackElo: 1500);
        await client.PlayMainLineAsync(game.Id, ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6", "h5f7"]);
        (await client.PostAsJsonAsync($"/api/games/{game.Id}/analysis", new { })).EnsureSuccessStatusCode();
        await client.WaitForAssessmentAsync(game.Id);

        var assessment = await client.GetFromJsonAsync<JsonElement>($"/api/games/{game.Id}/assessment");

        Assert.Equal(JsonValueKind.Null, assessment.GetProperty("gameRating").ValueKind);
    }
}
