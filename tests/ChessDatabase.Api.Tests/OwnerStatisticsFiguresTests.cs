using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;
using ChessDatabase.Api.Players;
using ChessDatabase.Api.Statistics;
namespace ChessDatabase.Api.Tests;

// The test project keeps its own JSON copies of these; here the API's own are meant.
using ApiAccuracy = ChessDatabase.Api.Statistics.AccuracyDto;
using ApiGameSummary = ChessDatabase.Api.Games.GameSummaryDto;

/// <summary>The edge cases of My statistics, straight on <see cref="OwnerStatistics.Of"/>: no database, no HTTP.</summary>
public class OwnerStatisticsFiguresTests
{
    private static readonly Dictionary<int, int> NoPlies = [];
    private static readonly Dictionary<int, (double? White, double? Black)> NoAccuracies = [];

    /// <summary>A Game the Owner played with White against an Opponent of this rating (null = unrated).</summary>
    private static (GameRecord Game, ApiGameSummary Row) Game(int id, int? opponentElo, GameResult result, string date, int? eventId = null)
    {
        var tournament = eventId is null ? null : new Games.EventDto(eventId.Value, $"Event {eventId}");
        var game = new GameRecord { Id = id, OwnerColour = OwnerColour.White, BlackElo = opponentElo, Result = result, Date = date, EventId = eventId };
        var row = new ApiGameSummary(id, date, OwnerColour.White, new Players.PlayerDto(id, $"Opponent {id}"), "Me", $"Opponent {id}",
            null, opponentElo, opponentElo, "", tournament, null, null, false);
        return (game, row);
    }

    [Fact]
    public void On_an_Elo_tie_the_newest_Game_is_the_highlight()
    {
        var stats = OwnerStatistics.Of([
            Game(1, 2000, GameResult.WhiteWins, "2026-01-01"),
            Game(2, 2000, GameResult.WhiteWins, "2026-03-01"),
            Game(3, 1900, GameResult.WhiteWins, "2026-05-01"),
        ], NoPlies, NoAccuracies);

        Assert.Equal(2, stats.Highlights.BestWin?.Id);
    }

    [Fact]
    public void A_tournament_needs_three_Games_against_rated_Opponents_to_be_the_best()
    {
        var stats = OwnerStatistics.Of([
            // Two rated wins and an unrated one: not enough.
            Game(1, 2200, GameResult.WhiteWins, "2026-01-01", eventId: 1),
            Game(2, 2200, GameResult.WhiteWins, "2026-01-02", eventId: 1),
            Game(3, null, GameResult.WhiteWins, "2026-01-03", eventId: 1),
            // Three rated Games, a weaker score: the best that qualifies.
            Game(4, 1600, GameResult.WhiteWins, "2026-02-01", eventId: 2),
            Game(5, 1600, GameResult.Draw, "2026-02-02", eventId: 2),
            Game(6, 1600, GameResult.BlackWins, "2026-02-03", eventId: 2),
        ], NoPlies, NoAccuracies);

        Assert.Equal(2, stats.Highlights.BestTournament?.Id);
    }

    [Fact]
    public void The_win_rate_counts_wins_only_while_the_score_counts_a_draw_half()
    {
        var score = OwnerStatistics.Of([
            Game(1, null, GameResult.WhiteWins, "2026-01-01"),
            Game(2, null, GameResult.Draw, "2026-01-02"),
        ], NoPlies, NoAccuracies).Score;

        Assert.Equal((75.0, 50.0, 1.5), (score.Percent, score.WinPercent, score.Points));
    }

    [Fact]
    public void Accuracy_is_the_Owners_side_of_the_analysed_Games_only()
    {
        var stats = OwnerStatistics.Of([
            Game(1, null, GameResult.WhiteWins, "2026-01-01"),
            Game(2, null, GameResult.Draw, "2026-01-02"),
        ], NoPlies, new Dictionary<int, (double? White, double? Black)> { [1] = (90.0, 40.0) });

        Assert.Equal(new ApiAccuracy(90.0, 90.0, null, 1, 1, 0), stats.Accuracy);
    }
}
