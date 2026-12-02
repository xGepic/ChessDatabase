import { Routes } from '@angular/router';
import { GameList } from './games/game-list';
import { NewGame } from './games/new-game';
import { GameReview } from './review/game-review';
import { SettingsPage } from './settings/settings-page';
import { AnalysisBoard } from './research/analysis-board';
import { MasterGamePage } from './research/master-game';
import { PlayersPage } from './people/players-page';
import { DossierPage } from './people/dossier-page';
import { OwnerStatisticsPage } from './people/owner-statistics-page';
import { TournamentsPage } from './people/tournaments-page';
import { TournamentPage } from './people/tournament-page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'games' },
  { path: 'games', component: GameList, title: 'Games · Chess Database' },
  { path: 'games/new', component: NewGame, title: 'New Game · Chess Database' },
  { path: 'games/:id', component: GameReview, title: 'Game · Chess Database' },
  { path: 'statistics', component: OwnerStatisticsPage, title: 'My statistics · Chess Database' },
  { path: 'players', component: PlayersPage, title: 'Players · Chess Database' },
  { path: 'players/:id', component: DossierPage, title: 'Dossier · Chess Database' },
  { path: 'tournaments', component: TournamentsPage, title: 'Tournaments · Chess Database' },
  { path: 'tournaments/:id', component: TournamentPage, title: 'Tournament · Chess Database' },
  { path: 'masters/:id', component: MasterGamePage, title: 'Master Game · Chess Database' },
  { path: 'board', component: AnalysisBoard, title: 'Analysis Board · Chess Database' },
  { path: 'settings', component: SettingsPage, title: 'Settings · Chess Database' },
  { path: '**', redirectTo: 'games' },
];
