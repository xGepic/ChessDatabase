using ChessDatabase.Api.Collection;
using ChessDatabase.Api.Games;
using ChessDatabase.Api.Statistics;

namespace ChessDatabase.Api.Tests;

public class PerformanceTests
{
    /// <summary>A Game the Owner played with White against an Opponent of this rating (null = unrated).</summary>
    private static GameRecord Game(int? opponentElo, GameResult result) =>
        new() { OwnerColour = OwnerColour.White, BlackElo = opponentElo, Result = result };

    [Fact]
    public void An_even_score_performs_at_the_Opponents_average()
    {
        Assert.Equal(1800, Performance.Of([Game(1700, GameResult.WhiteWins), Game(1900, GameResult.BlackWins)]));
    }

    [Fact]
    public void The_score_adds_FIDEs_rating_difference()
    {
        // 2 of 3 = 67%: +125; 1 of 3 = 33%: −125.
        Assert.Equal(1925, Performance.Of([Game(1800, GameResult.WhiteWins), Game(1800, GameResult.WhiteWins), Game(1800, GameResult.BlackWins)]));
        Assert.Equal(1675, Performance.Of([Game(1800, GameResult.WhiteWins), Game(1800, GameResult.BlackWins), Game(1800, GameResult.BlackWins)]));
    }

    [Fact]
    public void A_full_score_or_none_is_800_above_or_below()
    {
        Assert.Equal(2300, Performance.Of([Game(1500, GameResult.WhiteWins)]));
        Assert.Equal(700, Performance.Of([Game(1500, GameResult.BlackWins)]));
    }

    [Fact]
    public void Unrated_Opponents_are_left_out()
    {
        Assert.Equal(1600, Performance.Of([Game(1600, GameResult.Draw), Game(null, GameResult.BlackWins)]));
        Assert.Null(Performance.Of([Game(null, GameResult.WhiteWins)]));
        Assert.Null(Performance.Of([]));
    }
}
