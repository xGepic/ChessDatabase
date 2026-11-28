using ChessDatabase.Api.Collection;
using Microsoft.EntityFrameworkCore;

namespace ChessDatabase.Api.Games;

public sealed record EventDto(int Id, string Name);

public sealed record TagDto(int Id, string Name);

/// <summary>Autocomplete and filter choices for Events, Sites and Tags from earlier Games.</summary>
public static class LookupEndpoints
{
    public static void MapLookupEndpoints(this IEndpointRouteBuilder app)
    {
        // recent=true: Events with Games, the most recently used first (for suggestions on an empty field).
        app.MapGet("/api/events", async (string? search, bool? recent, CollectionDbContext db) =>
        {
            var events = await db.Events.AsNoTracking().ToListAsync();
            if (recent != true) return EventsAndTags.Search(events, e => e.Name, search).Select(e => new EventDto(e.Id, e.Name));

            var lastUsed = await db.Games.Where(g => g.EventId != null)
                .GroupBy(g => g.EventId!.Value)
                .Select(g => new { EventId = g.Key, Last = g.Max(x => x.Id) })
                .ToDictionaryAsync(x => x.EventId, x => x.Last);
            var term = search?.Trim() ?? "";
            return events
                .Where(e => lastUsed.ContainsKey(e.Id) && (term.Length == 0 || e.Name.Contains(term, StringComparison.CurrentCultureIgnoreCase)))
                .OrderByDescending(e => lastUsed[e.Id])
                .Take(20)
                .Select(e => new EventDto(e.Id, e.Name));
        });

        app.MapGet("/api/tags", async (string? search, CollectionDbContext db) =>
            EventsAndTags.Search(await db.Tags.AsNoTracking().ToListAsync(), t => t.Name, search)
                .Select(t => new TagDto(t.Id, t.Name)));

        app.MapGet("/api/sites", async (string? search, CollectionDbContext db) =>
        {
            var sites = await db.Games.Where(g => g.Site != null).Select(g => g.Site!).Distinct().ToListAsync();
            return EventsAndTags.Search(sites.DistinctBy(s => s.ToLowerInvariant()), s => s, search);
        });
    }
}
