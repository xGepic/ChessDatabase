using ChessDatabase.Api.Assessment;
using ChessDatabase.Api.Collection;
using ChessDatabase.Rules;

namespace ChessDatabase.Api.Tests;

public class MoveExplanationsTests
{
    /// <summary>Explains the last of <paramref name="moves"/>, with the evaluations before and after it.</summary>
    private static string? Explain(string[] moves, (int? Cp, int? Mate, string Line) best, (int? Cp, int? Mate, string Line) after)
    {
        var line = Line.FromUci(moves);
        return MoveExplanations.Explain(
            line.Positions[^2], line.Moves[^1],
            new StoredEvaluation(best.Cp, best.Mate, [.. best.Line.Split(' ', StringSplitOptions.RemoveEmptyEntries)]),
            new StoredEvaluation(after.Cp, after.Mate, [.. after.Line.Split(' ', StringSplitOptions.RemoveEmptyEntries)]));
    }

    [Fact]
    public void A_move_that_allows_mate_says_so()
    {
        Assert.Equal("Allows 4.Qxf7#.", Explain(
            ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6"], (30, null, "g7g6 h5f3"), (null, 1, "h5f7")));
        // Longer mates name the first move of the line (here only the wording is checked).
        Assert.Equal("Allows mate in 2, starting with 4.Bxf7+.", Explain(
            ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6"], (30, null, "g7g6 h5f3"), (null, 2, "c4f7 e8e7")));
    }

    [Fact]
    public void A_move_that_misses_mate_says_so()
    {
        Assert.Equal("Misses 4.Qxf7#.", Explain(
            ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6", "g1f3"], (null, 1, "h5f7"), (-700, null, "d7d5")));
    }

    [Fact]
    public void A_move_that_loses_material_names_what_is_lost()
    {
        Assert.Equal("Allows 2...bxa6, losing a bishop.", Explain(["e2e4", "e7e5", "f1a6"], (30, null, "g1f3"), (300, null, "b7a6")));
        Assert.Equal("Allows 2.dxe5, losing a pawn.", Explain(["d2d4", "e7e5"], (-30, null, "d7d5"), (100, null, "d4e5")));
    }

    [Fact]
    public void A_move_that_misses_winning_material_names_what_was_there()
    {
        // 2.Ba6?? hangs the bishop; 2...Nf6 ignores it and White saves it.
        Assert.Equal("Misses 2...bxa6, winning a bishop.", Explain(
            ["e2e4", "e7e5", "f1a6", "g8f6"], (300, null, "b7a6"), (30, null, "a6b5")));
    }

    [Fact]
    public void Otherwise_it_names_the_better_move_and_both_scores()
    {
        Assert.Equal("1.e4 was better: +0.30 instead of −0.10.", Explain(["a2a4"], (30, null, "e2e4 e7e5"), (10, null, "e7e5")));
    }

    [Fact]
    public void An_exchange_is_counted_once_it_has_settled()
    {
        // 3.Nxe5? Nxe5: counted after the recapture, not halfway through the line.
        Assert.Equal("Allows 3...Nxe5, losing a knight.", Explain(
            ["e2e4", "e7e5", "g1f3", "b8c6", "f3e5"], (30, null, "f1b5"), (200, null, "c6e5 d2d4 e5c6")));
    }
}
