using ChessDatabase.Api.Assessment;
using ChessDatabase.Rules;

namespace ChessDatabase.Api.Tests;

public class GamePhasesTests
{
    [Theory]
    [InlineData(Position.InitialFen, GamePhase.Opening)]
    // All 12 pieces still on, but Black's back rank is down to rooks and king.
    [InlineData("r4rk1/ppq1bppp/2n1pn2/3p4/3P4/2NBPN2/PPQ2PPP/R4RK1 w - - 0 12", GamePhase.Middlegame)]
    // Developed and castled, 4 pieces left on each back rank: still the opening.
    [InlineData("r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8", GamePhase.Opening)]
    // Queens and a pair of minor pieces off: 10 pieces left.
    [InlineData("r1b2rk1/ppp2ppp/2n2n2/4p3/4P3/2N2N2/PPP2PPP/R1B2RK1 w - - 0 10", GamePhase.Middlegame)]
    // Two rooks and a bishop each: 6 pieces left.
    [InlineData("2r2rk1/5ppp/4b3/8/8/4B3/5PPP/2R2RK1 w - - 0 30", GamePhase.Endgame)]
    public void A_position_s_phase_comes_from_what_is_left_on_the_board(string fen, GamePhase expected)
    {
        Assert.Equal(expected, GamePhases.Of(Position.FromFen(fen)));
    }

    [Fact]
    public void Each_move_gets_the_phase_of_the_position_before_it()
    {
        Assert.Equal(
            Enumerable.Repeat(GamePhase.Opening, 7),
            GamePhases.Of(Line.FromUci(["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6", "h5f7"])));
    }
}
