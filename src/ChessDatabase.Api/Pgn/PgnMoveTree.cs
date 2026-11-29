using ChessDatabase.Api.Collection;
using ChessDatabase.Rules;

namespace ChessDatabase.Api.Pgn;

/// <summary>Turns PGN moves into move tree nodes, checking every move against Chess Rules.</summary>
public sealed class PgnMoveTree
{
    /// <summary>Why the entry's moves cannot be read from the starting position, or null when they can.</summary>
    public static string? CustomStartReason(PgnEntry entry) =>
        entry.Tag("SetUp") == "1" || entry.Tag("FEN") is not null
            ? "Games from a custom starting position are not supported."
            : null;

    private readonly Dictionary<MoveNodeRecord, int> _childCounts = [];
    private int _rootCount;

    private PgnMoveTree() { }

    public List<MoveNodeRecord> Nodes { get; } = [];
    public List<string> MainLineUcis { get; } = [];

    /// <summary>The tree, or null with the move that is not legal.</summary>
    public static PgnMoveTree? Build(List<PgnMove> moves, out string? error)
    {
        var builder = new PgnMoveTree();
        error = builder.AddLine(Position.Initial, null, moves, isMainLine: true);
        return error is null ? builder : null;
    }

    private string? AddLine(Position start, MoveNodeRecord? parent, List<PgnMove> line, bool isMainLine)
    {
        var position = start;
        foreach (var pgnMove in line)
        {
            if (!position.TryParseSan(pgnMove.San, out var move))
                return $"Move {MoveLabel(position, pgnMove.San)} is not legal here.";

            var node = new MoveNodeRecord
            {
                Parent = parent,
                Order = NextOrder(parent),
                Uci = move.ToUci(),
                San = position.ToSan(move),
                CommentBefore = pgnMove.CommentBefore,
                CommentAfter = pgnMove.CommentAfter,
                Nags = [.. pgnMove.Nags.Where(n => n is >= 1 and <= 255).Distinct()],
            };
            Nodes.Add(node);

            // Variations replace this move: they start from the same position, after the same parent.
            foreach (var variation in pgnMove.Variations)
                if (AddLine(position, parent, variation, isMainLine: false) is { } error) return error;

            position = position.Play(move);
            if (isMainLine)
            {
                MainLineUcis.Add(node.Uci);
            }
            parent = node;
        }
        return null;
    }

    private int NextOrder(MoveNodeRecord? parent)
    {
        if (parent is null) return _rootCount++;
        _childCounts.TryGetValue(parent, out var count);
        _childCounts[parent] = count + 1;
        return count;
    }

    private static string MoveLabel(Position position, string san) =>
        $"{position.FullmoveNumber}{(position.SideToMove == Color.White ? "." : "...")} {san}";
}
