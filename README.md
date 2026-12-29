# Chess Database

A personal chess database for one over-the-board player's own games, in the spirit of ChessBase. It runs on your own PC, is used in the browser, and keeps everything in one local SQLite file.

## What it does

- **Enter games** on a board or load the moves from PGN, with variations, annotations, tags and notes.
- **Analyse with Stockfish**: live lines while you step through a game, and a full game analysis with accuracy, an evaluation graph and a sentence on every inaccuracy, mistake and blunder.
- **Opening tree** over your own games, next to what masters played and the endgame tablebase (both from Lichess).
- **Players, tournaments and statistics**: your score against each opponent, performance ratings, best and worst results.
- **Export** as PGN, PDF or board diagram, with daily backups, in English and German.

## Built with

C# and ASP.NET Core on .NET 11, EF Core with SQLite, SignalR, Stockfish over UCI, and Angular 22 with chessground.

## Run it

Needs Windows 10 or 11, the .NET 11 SDK and Node.js 24 or later. Stockfish is optional; its path is set under Settings → Engine.

```powershell
dotnet run --project src/ChessDatabase.Api   # backend, http://localhost:5080
cd ui; npm ci; npm start                     # UI, in a second terminal
```

Then open <http://localhost:4200>.

## Tests

```powershell
dotnet test ChessDatabase.slnx
```

Runs the rules tests (perft, SAN, FEN), the API tests against a temporary SQLite file, the UI's unit specs and Playwright smoke tests in headless Edge. None of them needs Stockfish.

## Project layout

| Folder | Contents |
|---|---|
| [src/ChessDatabase.Rules/](src/ChessDatabase.Rules/) | The chess rules: legal moves, SAN, FEN, position hashes |
| [src/ChessDatabase.Api/](src/ChessDatabase.Api/) | The backend: HTTP API, the database, the engine host, game analysis, export and backups |
| [ui/](ui/) | The Angular UI |
| [tests/](tests/) | Rules, API and smoke tests, and a scripted engine that stands in for Stockfish |
| [website/](website/) | The product page: static, with a 3D board. `npm start` in the folder shows it |
| [docs/](docs/) | Spec, decisions and tickets |

## More

- [Details](docs/details.md): every feature at length, where the data lives, and how the tests are organised
- [Spec](docs/specs/0001-chess-database.md), [decisions](docs/adr/) and [glossary](GLOSSARY.md)
- Credits: the "wood4" board from Lichess (AGPLv3+), the Maestro pieces by sadsnake1 (CC BY-NC-SA 4.0) and the Lichess opening dataset (CC0)
