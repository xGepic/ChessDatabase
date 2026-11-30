using ChessDatabase.Api.Players;
using ChessDatabase.Api.Collection;
using Microsoft.EntityFrameworkCore;
using static ChessDatabase.Api.Games.GameValues;

namespace ChessDatabase.Api.Games;

public static class GameEndpoints
{
    public static void MapGameEndpoints(this IEndpointRouteBuilder app)
    {
        var games = app.MapGroup("/api/games");

        games.MapGet("/", async ([AsParameters] GameListQuery query, CollectionDbContext db) =>
        {
            var errors = query.Validate();
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            return Results.Ok((await query.RunAsync(db)).Select(r => r.Row));
        });

        games.MapGet("/{id:int}", async (int id, CollectionDbContext db) =>
            await GameQueries.LoadGameDtoAsync(db, id) is { } game ? Results.Ok(game) : Results.NotFound());

        games.MapPost("/", async (GameDetailsRequest body, CollectionDbContext db, GameMoves gameMoves) =>
        {
            var errors = await ValidateAsync(body, db);
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var game = new GameRecord { CreatedAt = DateTime.UtcNow };
            gameMoves.DeriveForNew(game, []);
            await ApplyAsync(body, game, db);
            db.Games.Add(game);
            await db.SaveChangesAsync();
            return Results.Created($"/api/games/{game.Id}", await GameQueries.LoadGameDtoAsync(db, game.Id));
        });

        games.MapPut("/{id:int}", async (int id, GameDetailsRequest body, CollectionDbContext db) =>
        {
            var game = await db.Games.Include(g => g.Tags).SingleOrDefaultAsync(g => g.Id == id);
            if (game is null) return Results.NotFound();
            var errors = await ValidateAsync(body, db);
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var previousOpponentId = game.OpponentId;
            await ApplyAsync(body, game, db);
            await db.SaveChangesAsync();
            // Another Opponent chosen: the previous one goes if this was their last Game.
            if (game.OpponentId != previousOpponentId) await PlayerCleanup.RemoveIfUnusedAsync(db, previousOpponentId);
            return Results.Ok(await GameQueries.LoadGameDtoAsync(db, id));
        });

        games.MapDelete("/{id:int}", async (int id, CollectionDbContext db) =>
        {
            var opponentId = await db.Games.Where(g => g.Id == id).Select(g => (int?)g.OpponentId).SingleOrDefaultAsync();
            if (opponentId is null) return Results.NotFound();
            await db.Games.Where(g => g.Id == id).ExecuteDeleteAsync();
            // The Opponent goes with their last Game.
            await PlayerCleanup.RemoveIfUnusedAsync(db, opponentId.Value);
            return Results.NoContent();
        });

        games.MapMoveTreeEndpoints();
        games.MapAnnotationEndpoints();
        games.MapExportEndpoints();
    }

    private static async Task<Dictionary<string, string[]>> ValidateAsync(GameDetailsRequest body, CollectionDbContext db)
    {
        var errors = new Dictionary<string, string[]>();
        if (body.OwnerColour is null) errors["ownerColour"] = ["Choose the colour you played."];
        if (body.OpponentId is { } opponentId)
        {
            if (!await db.Players.AnyAsync(p => p.Id == opponentId)) errors["opponentId"] = ["Choose an existing Opponent."];
        }
        else if (OptionalText(body.OpponentName) is null) errors["opponentId"] = ["Choose an Opponent."];
        if (!GameResults.TryParsePgn(body.Result, out _))
            errors["result"] = ["A Game needs a result: 1-0, 0-1 or 1/2-1/2."];
        if (body.WhiteElo is < 0 or > MaxElo) errors["whiteElo"] = [EloOutOfRange];
        if (body.BlackElo is < 0 or > MaxElo) errors["blackElo"] = [EloOutOfRange];
        if (!string.IsNullOrWhiteSpace(body.Date) && !GameDates.IsValid(body.Date)) errors["date"] = [GameDates.FormatMessage];

        CheckLength("event", body.Event, GameDetailLimits.Event);
        CheckLength("site", body.Site, GameDetailLimits.Site);
        CheckLength("round", body.Round, GameDetailLimits.Round);
        CheckLength("opponentTitle", body.OpponentTitle, GameDetailLimits.Title);
        CheckLength("timeControl", body.TimeControl, GameDetailLimits.TimeControl);
        CheckLength("notes", body.Notes, GameDetailLimits.Notes);
        foreach (var tag in body.Tags ?? []) CheckLength("tags", tag, GameDetailLimits.Tag);
        return errors;

        void CheckLength(string field, string? value, int max)
        {
            if (value?.Trim().Length > max) errors[field] = [$"At most {max} characters."];
        }
    }

    private static async Task ApplyAsync(GameDetailsRequest body, GameRecord game, CollectionDbContext db)
    {
        game.OwnerColour = body.OwnerColour!.Value;
        if (body.OpponentId is { } opponentId) game.OpponentId = opponentId;
        else game.Opponent = await FindOrCreatePlayerAsync(db, OptionalText(body.OpponentName)!);
        game.WhiteElo = Unrated(body.WhiteElo);
        game.BlackElo = Unrated(body.BlackElo);
        game.OpponentTitle = OptionalText(body.OpponentTitle);
        game.Result = GameResults.ParsePgn(body.Result!);
        game.Date = OptionalText(body.Date);
        game.Site = OptionalText(body.Site);
        game.Round = OptionalText(body.Round);
        game.TimeControl = OptionalText(body.TimeControl);
        game.Notes = OptionalText(body.Notes);
        game.Event = await EventsAndTags.FindOrCreateEventAsync(db, body.Event);
        game.Tags = await EventsAndTags.FindOrCreateTagsAsync(db, body.Tags ?? []);
    }

    /// <summary>The Player with this name (letter case aside), or a new one, saved with the Game.</summary>
    private static async Task<PlayerRecord> FindOrCreatePlayerAsync(CollectionDbContext db, string name) =>
        (await db.Players.ToListAsync()).FirstOrDefault(p => Names.Same(p.Name, name))
        ?? db.Players.Add(new PlayerRecord { Name = name }).Entity;
}
