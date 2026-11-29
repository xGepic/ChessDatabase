using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ChessDatabase.Tests.Shared;

/// <summary>
/// Test data from PGN, through the same API the Owner uses: each Game is created with the details
/// from its tags (as on New Game), then its moves are loaded from the PGN. The Owner's side is the
/// one whose name has the same words as the Owner name in Settings ("Mustermann, Max" for "Max
/// Mustermann").
/// </summary>
public static partial class PgnSeed
{
    /// <returns>The new Games' ids, in PGN order.</returns>
    public static async Task<List<int>> AddAsync(HttpClient http, string pgn)
    {
        var settings = await http.GetFromJsonAsync<JsonElement>("/api/settings");
        var owner = Words(settings.GetProperty("ownerName").GetString() ?? "");
        var ids = new List<int>();
        foreach (var game in SplitGames(pgn))
            ids.Add(await AddOneAsync(http, game, owner));
        return ids;
    }

    private static async Task<int> AddOneAsync(HttpClient http, string pgn, HashSet<string> owner)
    {
        var tags = TagPattern().Matches(pgn).ToDictionary(m => m.Groups[1].Value, m => m.Groups[2].Value);
        string? Tag(string name) => tags.TryGetValue(name, out var v) && v is not ("" or "?") ? v : null;
        int? Elo(string name) => int.TryParse(Tag(name), out var elo) && elo > 0 ? elo : null;

        var ownerIsWhite = Words(Tag("White") ?? "").SetEquals(owner);
        if (!ownerIsWhite && !Words(Tag("Black") ?? "").SetEquals(owner))
            throw new InvalidOperationException($"Neither side is the Owner in:\n{pgn}");
        var opponentName = ownerIsWhite ? Tag("Black") : Tag("White");

        var player = await PostAsync(http, "/api/players", new { name = opponentName });
        var game = await PostAsync(http, "/api/games", new
        {
            ownerColour = ownerIsWhite ? "white" : "black",
            opponentId = player.GetProperty("id").GetInt32(),
            whiteElo = Elo("WhiteElo"),
            blackElo = Elo("BlackElo"),
            result = Tag("Result"),
            date = Date(Tag("Date")),
            @event = Tag("Event"),
            site = Tag("Site"),
            round = Tag("Round"),
            timeControl = Tag("TimeControl"),
            notes = Tag("Notes"),
            tags = (Tag("Tags") ?? "").Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries),
            opponentTitle = ownerIsWhite ? Tag("BlackTitle") : Tag("WhiteTitle"),
        });
        var id = game.GetProperty("id").GetInt32();

        var movetext = TagPattern().Replace(pgn, "");
        if (MovePattern().IsMatch(movetext))
            await PostAsync(http, $"/api/games/{id}/moves/pgn", new { pgn });
        return id;
    }

    private static async Task<JsonElement> PostAsync(HttpClient http, string url, object body)
    {
        var response = await http.PostAsJsonAsync(url, body);
        if (!response.IsSuccessStatusCode)
            throw new InvalidOperationException($"POST {url} failed: {await response.Content.ReadAsStringAsync()}");
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    /// <summary>A Game starts at a tag that follows move text.</summary>
    private static IEnumerable<string> SplitGames(string pgn)
    {
        var current = new List<string>();
        var hasMoves = false;
        foreach (var line in pgn.Replace("\r\n", "\n").Split('\n'))
        {
            var trimmed = line.Trim();
            if (trimmed.StartsWith('[') && hasMoves)
            {
                yield return string.Join('\n', current);
                current.Clear();
                hasMoves = false;
            }
            current.Add(line);
            if (trimmed.Length > 0 && !trimmed.StartsWith('[')) hasMoves = true;
        }
        if (current.Any(l => l.Trim().Length > 0)) yield return string.Join('\n', current);
    }

    /// <summary>"2025.03.12" → "2025-03-12", "2025.07.??" → "2025-07", "????.??.??" → null.</summary>
    private static string? Date(string? pgnDate)
    {
        if (pgnDate is null) return null;
        var parts = pgnDate.Split('.').TakeWhile(p => p.Length > 0 && !p.Contains('?')).ToList();
        return parts.Count == 0 ? null : string.Join('-', parts);
    }

    private static HashSet<string> Words(string name) =>
        [.. WordPattern().Matches(name.ToLowerInvariant()).Select(m => m.Value)];

    [GeneratedRegex(@"\[(\w+)\s+""((?:[^""\\]|\\.)*)""\]")]
    private static partial Regex TagPattern();

    [GeneratedRegex(@"[a-h1-8KQRBNSLDT]")]
    private static partial Regex MovePattern();

    [GeneratedRegex(@"\p{L}+")]
    private static partial Regex WordPattern();
}
