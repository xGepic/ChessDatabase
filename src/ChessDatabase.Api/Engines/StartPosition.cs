using ChessDatabase.Rules;

namespace ChessDatabase.Api.Engines;

/// <summary>
/// Where the Engine's moves start: the starting position, or a position set up on the Analysis Board,
/// sent as a FEN.
/// </summary>
public static class StartPosition
{
    /// <summary>Reads the FEN (null or empty: the starting position). Returns why it can't be used, or null.</summary>
    public static string? Read(string? fen, out Position start)
    {
        start = Position.Initial;
        if (string.IsNullOrWhiteSpace(fen)) return null;
        try
        {
            start = Position.FromFen(fen.Trim());
        }
        catch (FormatException e)
        {
            return e.Message;
        }
        return start.SetupProblem();
    }
}
