using ChessDatabase.Api.Assessment;
using ChessDatabase.Api.Engines;

namespace ChessDatabase.Api.Tests;

public class MissedWinsTests
{
    private static readonly EngineScore Plus10 = new(null, 2), Plus3 = new(300, null);

    [Fact]
    public void Giving_back_two_pawns_after_the_Opponents_blunder_is_a_Missed_Win()
    {
        // Before: mate in 2 (counted as +10). After: the Opponent to move at −7, so +7 for the mover.
        Assert.True(MissedWins.Is(MoveClassification.Blunder, MoveClassification.Inaccuracy, false, Plus10, new EngineScore(-700, null)));
        Assert.True(MissedWins.Is(MoveClassification.Mistake, null, false, Plus10, new EngineScore(-800, null)));
    }

    [Fact]
    public void Not_a_Missed_Win_without_an_Opponents_error_or_when_little_is_given_back()
    {
        Assert.False(MissedWins.Is(MoveClassification.Inaccuracy, null, false, Plus10, new EngineScore(-500, null)));
        Assert.False(MissedWins.Is(MoveClassification.Blunder, null, false, Plus10, new EngineScore(-850, null)));
        Assert.False(MissedWins.Is(MoveClassification.Blunder, null, true, Plus10, new EngineScore(-500, null)));   // the Engine's own move
        Assert.False(MissedWins.Is(MoveClassification.Blunder, null, false, new EngineScore(150, null), new EngineScore(100, null))); // not ahead enough
    }

    [Fact]
    public void A_move_that_is_a_mistake_already_is_not_a_Missed_Win_too()
    {
        Assert.False(MissedWins.Is(MoveClassification.Blunder, MoveClassification.Mistake, false, Plus3, new EngineScore(0, null)));
    }

    [Fact]
    public void Mates_count_as_ten_pawns()
    {
        Assert.Equal((1000, -1000, -1000, 1000), (MissedWins.Cp(new(null, 3)), MissedWins.Cp(new(null, -3)), MissedWins.Cp(new(null, 0)), MissedWins.Cp(new(1500, null))));
    }
}
